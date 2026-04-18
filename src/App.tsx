import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useDropzone } from 'react-dropzone'
import imageCompression from 'browser-image-compression'
import { jsPDF } from 'jspdf'
import { SortableImageCard } from './components/SortableImageCard'
import type { ImageItem } from './types'
import './App.css'

const storageKey = 'image-pdf-session'
const themeKey = 'image-pdf-theme'
const sizeKey = 'image-pdf-page-size'

function App() {
  const [images, setImages] = useState<ImageItem[]>([])
  const [pageSize, setPageSize] = useState<'a4' | 'letter'>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem(sizeKey) as 'a4' | 'letter') ?? 'a4'
    }
    return 'a4'
  })
  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(themeKey) === 'dark'
    }
    return false
  })
  const [cameraOn, setCameraOn] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [progress, setProgress] = useState(0)
  const [isDraggingUpload, setIsDraggingUpload] = useState(false)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))

  useEffect(() => {
    if (typeof window === 'undefined') return
    const saved = localStorage.getItem(storageKey)
    if (!saved) return
    try {
      setImages(JSON.parse(saved) as ImageItem[])
    } catch {
      localStorage.removeItem(storageKey)
    }
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode)
    localStorage.setItem(themeKey, isDarkMode ? 'dark' : 'light')
  }, [isDarkMode])

  useEffect(() => {
    if (images.length) {
      localStorage.setItem(storageKey, JSON.stringify(images))
    } else {
      localStorage.removeItem(storageKey)
    }
  }, [images])

  useEffect(() => {
    localStorage.setItem(sizeKey, pageSize)
  }, [pageSize])

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream
      videoRef.current
        .play()
        .catch(() => {
          /* autoplay may be blocked; user can still interact */
        })
    }
  }, [stream])

  useEffect(() => {
    return () => {
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [stream])

  const fileToDataUrl = useCallback((file: File) => {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result)
        } else {
          reject(new Error('Unable to read file as data URL'))
        }
      }
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(file)
    })
  }, [])

  const compressFile = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/') || file.size < 3_500_000) {
      return file
    }

    try {
      const compressedBlob = await imageCompression(file, {
        maxSizeMB: 1,
        maxWidthOrHeight: 1800,
        useWebWorker: true,
      })
      return new File([compressedBlob], file.name, { type: compressedBlob.type })
    } catch {
      return file
    }
  }, [])

  const createImageItem = useCallback(
    async (file: File): Promise<ImageItem> => {
      const compressed = await compressFile(file)
      const dataUrl = await fileToDataUrl(compressed)
      return {
        id: crypto.randomUUID(),
        name: compressed.name,
        type: compressed.type,
        size: compressed.size,
        preview: dataUrl,
        dataUrl,
      }
    },
    [compressFile, fileToDataUrl],
  )

  const addFiles = useCallback(
    async (files: File[]) => {
      const items: ImageItem[] = []
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue
        items.push(await createImageItem(file))
      }
      if (items.length) {
        setImages((current) => [...current, ...items])
      }
    },
    [createImageItem],
  )

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      addFiles(acceptedFiles)
    },
    [addFiles],
  )

  const { getRootProps, getInputProps, open } = useDropzone({
    onDrop,
    accept: {
      'image/*': ['.jpg', '.jpeg', '.png', '.webp'],
    },
    noClick: true,
    noKeyboard: true,
    multiple: true,
    onDragEnter: () => setIsDraggingUpload(true),
    onDragLeave: () => setIsDraggingUpload(false),
    onDropAccepted: () => setIsDraggingUpload(false),
    onDropRejected: () => setIsDraggingUpload(false),
  })

  const openCamera = async () => {
    setCameraError(null)
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      setStream(mediaStream)
      setCameraOn(true)
    } catch (firstError) {
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        })
        setStream(fallbackStream)
        setCameraOn(true)
      } catch {
        setCameraError('Camera access denied or unavailable.')
      }
    }
  }

  const stopCamera = () => {
    stream?.getTracks().forEach((track) => track.stop())
    setStream(null)
    setCameraOn(false)
  }

  const handleCapture = async () => {
    if (!videoRef.current) return
    const video = videoRef.current
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth || 1280
    canvas.height = video.videoHeight || 720
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92)
    const blob = await (await fetch(dataUrl)).blob()
    const file = new File([blob], `capture-${Date.now()}.jpg`, { type: 'image/jpeg' })
    await addFiles([file])
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    setImages((items) => {
      const oldIndex = items.findIndex((item) => item.id === active.id)
      const newIndex = items.findIndex((item) => item.id === over.id)
      return arrayMove(items, oldIndex, newIndex)
    })
  }

  const removeImage = (id: string) => {
    setImages((items) => items.filter((item) => item.id !== id))
  }

  const clearAll = () => {
    setImages([])
    stopCamera()
  }

  const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = src
    })

  const generatePDF = async () => {
    if (!images.length) return
    setIsGenerating(true)
    setProgress(0)

    try {
      const pdf = new jsPDF({ unit: 'pt', format: pageSize })
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()

      for (const [index, image] of images.entries()) {
        const img = await loadImage(image.dataUrl)
        const ratio = Math.min(pageWidth / img.width, pageHeight / img.height)
        const displayWidth = img.width * ratio
        const displayHeight = img.height * ratio
        const x = (pageWidth - displayWidth) / 2
        const y = (pageHeight - displayHeight) / 2
        if (index > 0) {
          pdf.addPage()
        }

        const convertCanvas = document.createElement('canvas')
        convertCanvas.width = img.width
        convertCanvas.height = img.height
        const convertCtx = convertCanvas.getContext('2d')
        if (!convertCtx) continue
        convertCtx.drawImage(img, 0, 0, img.width, img.height)
        const imageData = image.type === 'image/png'
          ? convertCanvas.toDataURL('image/png')
          : convertCanvas.toDataURL('image/jpeg', 0.92)
        const format = image.type === 'image/png' ? 'PNG' : 'JPEG'
        pdf.addImage(imageData, format, x, y, displayWidth, displayHeight)
        setProgress(Math.round(((index + 1) / images.length) * 100))
      }
      pdf.save('images-to-pdf.pdf')
    } catch (error) {
      console.error(error)
    } finally {
      setTimeout(() => {
        setIsGenerating(false)
        setProgress(0)
      }, 400)
    }
  }

  const totalSize = useMemo(
    () => images.reduce((sum, item) => sum + item.size, 0),
    [images],
  )

  const summary = images.length
    ? `${images.length} image${images.length > 1 ? 's' : ''} · ${(totalSize / 1024 / 1024).toFixed(2)} MB`
    : 'Drop images or open the camera to begin.'

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Image to PDF</p>
          <h1>Convert Images to PDF Instantly — Free, No Upload, 100% Private</h1>
          <p className="tagline">Works in your browser. No files leave your device.</p>
        </div>
        <button className="theme-toggle" onClick={() => setIsDarkMode((mode) => !mode)}>
          {isDarkMode ? 'Switch to Light' : 'Switch to Dark'}
        </button>
      </header>

      <section className="workflow-grid">
        <div className="upload-panel">
          <div
            {...getRootProps({
              className: `dropzone ${isDraggingUpload ? 'drag-active' : ''}`,
            })}
          >
            <input {...getInputProps()} />
            <div className="dropzone-copy">
              <span className="dropzone-icon" aria-hidden="true">
                ⬆︎
              </span>
              <div>
                <p className="dropzone-title">Drag & drop images here</p>
                <p className="dropzone-subtitle">JPG, PNG, WEBP · up to 20 uploads</p>
              </div>
            </div>
          </div>

          <div className="upload-actions">
            <button className="button secondary" onClick={open} type="button">
              Browse files
            </button>
            <button className="button secondary" onClick={cameraOn ? stopCamera : openCamera} type="button">
              {cameraOn ? 'Close camera' : 'Open camera'}
            </button>
            <button className="button danger" onClick={clearAll} type="button" disabled={!images.length}>
              Clear all
            </button>
          </div>

          {cameraError ? <p className="error-message">{cameraError}</p> : null}

          {cameraOn ? (
            <div className="camera-panel">
              <video ref={videoRef} autoPlay playsInline muted />
              <button className="button primary" onClick={handleCapture} type="button">
                Capture photo
              </button>
            </div>
          ) : null}

          <div className="settings-panel">
            <div className="page-size">
              <span className="label">PDF page size</span>
              <div className="size-options">
                <label>
                  <input
                    type="radio"
                    name="page-size"
                    value="a4"
                    checked={pageSize === 'a4'}
                    onChange={() => setPageSize('a4')}
                  />
                  A4
                </label>
                <label>
                  <input
                    type="radio"
                    name="page-size"
                    value="letter"
                    checked={pageSize === 'letter'}
                    onChange={() => setPageSize('letter')}
                  />
                  Letter
                </label>
              </div>
            </div>

            <div className="summary-card">
              <p className="summary-title">Current session</p>
              <p>{summary}</p>
            </div>
          </div>
        </div>

        <div className="preview-panel">
          <div className="panel-header">
            <div>
              <h2>Preview & reorder</h2>
              <p>Drag images to reorder PDF pages before export.</p>
            </div>
            <span className="badge">{images.length} items</span>
          </div>

          <div className="preview-list-wrapper">
            {images.length ? (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                <SortableContext items={images.map((item) => item.id)} strategy={verticalListSortingStrategy}>
                  <ul className="preview-list">
                    {images.map((image) => (
                      <SortableImageCard key={image.id} id={image.id} image={image} onRemove={removeImage} />
                    ))}
                  </ul>
                </SortableContext>
              </DndContext>
            ) : (
              <div className="empty-state">
                <p>No images selected yet.</p>
                <p>Add a few images to preview them here.</p>
              </div>
            )}
          </div>

          <div className="generate-panel">
            <button className="button primary large" onClick={generatePDF} disabled={!images.length || isGenerating} type="button">
              {isGenerating ? `Generating ${progress}%` : 'Generate PDF'}
            </button>
            {isGenerating ? <progress value={progress} max={100} className="progress-bar" /> : null}
          </div>
        </div>
      </section>
    </div>
  )
}

export default App
