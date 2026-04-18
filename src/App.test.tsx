import { render, screen } from '@testing-library/react'
import { test, expect } from 'vitest'
import App from './App'

test('renders app heading', () => {
  render(<App />)
  expect(screen.getByText(/Convert photos into a polished PDF/i)).toBeTruthy()
})
