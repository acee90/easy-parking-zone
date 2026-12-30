import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { StarRatingInput } from './StarRatingInput'

describe('StarRatingInput', () => {
  it('한 번 눌러 0.5점부터 5점까지 반 점 단위로 고른다', () => {
    const onChange = vi.fn()
    render(<StarRatingInput value={0} onChange={onChange} />)
    for (const button of screen.getAllByRole('button')) fireEvent.click(button)
    expect(onChange.mock.calls.flat()).toEqual([0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5])
  })
})
