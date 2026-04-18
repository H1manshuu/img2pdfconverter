import { CSS } from '@dnd-kit/utilities'
import { useSortable } from '@dnd-kit/sortable'
import type { ImageItem } from '../types'

interface SortableImageCardProps {
  id: string
  image: ImageItem
  onRemove: (id: string) => void
}

export function SortableImageCard({ id, image, onRemove }: SortableImageCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })

  return (
    <li
      ref={setNodeRef}
      className="preview-card"
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.85 : 1,
      }}
    >
      <button type="button" className="drag-handle" {...attributes} {...listeners} aria-label="Drag to reorder">
        ☰
      </button>
      <img src={image.preview} alt={image.name} />
      <div className="preview-card-content">
        <strong>{image.name}</strong>
        <span>{(image.size / 1024).toFixed(0)} KB</span>
      </div>
      <button type="button" className="remove-button" onClick={() => onRemove(id)} aria-label={`Remove ${image.name}`}>
        Remove
      </button>
    </li>
  )
}
