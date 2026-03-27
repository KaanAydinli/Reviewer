import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  fetchMyLabs,
  createLab,
  joinLab,
  switchLab,
  leaveLab
} from '@/hooks/useLabApi'

describe('useLabApi', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('fetchMyLabs makes GET request to /labs/my', async () => {
    const mockData = { role: 'attendee', joined_labs: [] }
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockData
    })

    const data = await fetchMyLabs()
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/labs/my'),
      expect.objectContaining({ credentials: 'include' })
    )
    expect(data.role).toBe('attendee')
  })

  it('createLab makes POST request with name', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ selected_lab_id: '123' })
    })

    await createLab('My Test Lab')
    
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/labs/create'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ name: 'My Test Lab' })
      })
    )
  })

  it('joinLab makes POST request with invite code', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ lab_id: '456' })
    })

    await joinLab('ABCDEF')
    
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/labs/join'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ invite_code: 'ABCDEF', display_name: undefined })
      })
    )
  })
})
