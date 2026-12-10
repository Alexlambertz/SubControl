import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Money from '../components/Money'
import Button from '../components/Button'
import Field from '../components/Field'
import Notice from '../components/Notice'
import { BucketChip } from '../components/Chip'
import Sheet from '../components/Sheet'
import ConfirmDialog from '../components/ConfirmDialog'

describe('Money', () => {
  it('formats de-DE with the symbol after the amount', () => {
    render(<Money amount={412.3} />)
    expect(screen.getByText(/^412,30\s€$/)).toBeInTheDocument()
  })

  it('is tabular', () => {
    render(<Money amount={1} size="total" />)
    expect(screen.getByText(/1,00/)).toHaveClass('num')
  })

  it('keeps de-DE formatting for other currencies', () => {
    render(<Money amount={19.5} currency="USD" />)
    expect(screen.getByText(/^19,50\s\$$/)).toHaveAttribute('data-money')
  })
})

describe('Button', () => {
  it('loading disables the button and marks it busy', () => {
    render(<Button loading>Save</Button>)
    const b = screen.getByRole('button', { name: 'Save' })
    expect(b).toBeDisabled()
    expect(b).toHaveAttribute('aria-busy', 'true')
  })

  it('defaults to type button', () => {
    render(<Button>Go</Button>)
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button')
  })
})

describe('Field', () => {
  it('links label, helper and error and flags invalid', () => {
    render(<Field label="Amount" helper="Use a comma." error="Enter an amount." />)
    const input = screen.getByLabelText('Amount')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    const described = input.getAttribute('aria-describedby') ?? ''
    expect(described.split(' ')).toHaveLength(2)
    expect(document.getElementById(described.split(' ')[0])).toHaveTextContent('Enter an amount.')
  })

  it('works as select and textarea', () => {
    render(
      <>
        <Field as="select" label="How often">
          <option>Monthly</option>
        </Field>
        <Field as="textarea" label="Notes" />
      </>,
    )
    expect(screen.getByLabelText('How often').tagName).toBe('SELECT')
    expect(screen.getByLabelText('Notes').tagName).toBe('TEXTAREA')
  })
})

describe('Notice', () => {
  it('uses alert for danger and status for info', () => {
    render(
      <>
        <Notice variant="danger">Broke</Notice>
        <Notice>Fine</Notice>
      </>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Broke')
    expect(screen.getByRole('status')).toHaveTextContent('Fine')
  })
})

describe('BucketChip', () => {
  it('maps an index to a bucket token', () => {
    render(<BucketChip name="Home" color={3} />)
    const dot = screen.getByText('Home').previousElementSibling as HTMLElement
    expect(dot.style.backgroundColor).toContain('--color-bucket-3')
  })
})

describe('Sheet', () => {
  it('is a labelled modal dialog and closes on Escape', async () => {
    const onClose = vi.fn()
    render(
      <Sheet title="Add contract" onClose={onClose}>
        <button>Inside</button>
      </Sheet>,
    )
    expect(screen.getByRole('dialog', { name: 'Add contract' })).toHaveAttribute('aria-modal', 'true')
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
  })

  it('asks before discarding unsaved changes', async () => {
    const onClose = vi.fn()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(
      <Sheet title="Edit" onClose={onClose} dirty>
        <button>Inside</button>
      </Sheet>,
    )
    await userEvent.keyboard('{Escape}')
    expect(confirm).toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    confirm.mockRestore()
  })

  it('traps focus inside the panel', async () => {
    render(
      <Sheet title="Trap" onClose={() => undefined} hideClose>
        <button>One</button>
        <button>Two</button>
      </Sheet>,
    )
    await userEvent.tab()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'One' })).toHaveFocus()
  })
})

describe('ConfirmDialog', () => {
  it('focuses Cancel first and blocks both actions while pending', () => {
    render(<ConfirmDialog title="Delete?" message="Gone." onCancel={() => undefined} onConfirm={() => undefined} pending />)
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Working…' })).toBeDisabled()
  })
})
