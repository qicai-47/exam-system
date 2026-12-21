import { beforeEach, describe, expect, it } from 'vitest'
import type { AttemptState } from '../api/types'
import {
  clearPendingAnswers,
  draftStorageKey,
  loadPendingAnswers,
  savePendingAnswers,
} from './attemptDraftStorage'

function makeState(): AttemptState {
  const now = new Date().toISOString()
  return {
    attemptId: 41,
    examId: 12,
    examTitle: 'draft test',
    status: 'IN_PROGRESS',
    startedAt: now,
    deadlineAt: now,
    serverTime: now,
    questions: [
      {
        examQuestionId: 101,
        order: 1,
        type: 'SINGLE_CHOICE',
        stem: 'q1',
        score: 5,
        options: [
          { id: 1001, optionKey: 'A', content: 'a', order: 1 },
          { id: 1002, optionKey: 'B', content: 'b', order: 2 },
        ],
      },
      {
        examQuestionId: 102,
        order: 2,
        type: 'MULTIPLE_CHOICE',
        stem: 'q2',
        score: 5,
        options: [
          { id: 2001, optionKey: 'A', content: 'a', order: 1 },
          { id: 2002, optionKey: 'B', content: 'b', order: 2 },
        ],
      },
    ],
    answers: [],
  }
}

describe('attemptDraftStorage', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it('round-trips pending answers for a specific attempt and clears them on demand', () => {
    savePendingAnswers(41, [
      { examQuestionId: 101, selectedOptionIds: [1001] },
      { examQuestionId: 102, selectedOptionIds: [2001, 2002] },
    ])
    expect(loadPendingAnswers(makeState())).toEqual([
      { examQuestionId: 101, selectedOptionIds: [1001] },
      { examQuestionId: 102, selectedOptionIds: [2001, 2002] },
    ])
    expect(loadPendingAnswers({ ...makeState(), attemptId: 99 })).toEqual([])
    clearPendingAnswers(41)
    expect(sessionStorage.getItem(draftStorageKey(41))).toBeNull()
    expect(loadPendingAnswers(makeState())).toEqual([])
  })

  it('drops unknown questions/options and deduplicates repeated option ids', () => {
    sessionStorage.setItem(
      draftStorageKey(41),
      JSON.stringify([
        { examQuestionId: 101, selectedOptionIds: [1001, 1001] },
        { examQuestionId: 102, selectedOptionIds: [9999] },
        { examQuestionId: 999, selectedOptionIds: [1001] },
        { examQuestionId: '101', selectedOptionIds: [1002] },
      ]),
    )
    expect(loadPendingAnswers(makeState())).toEqual([
      { examQuestionId: 101, selectedOptionIds: [1001] },
    ])
  })

  it('removes malformed or wholly invalid drafts instead of applying them', () => {
    sessionStorage.setItem(draftStorageKey(41), '{broken json')
    expect(loadPendingAnswers(makeState())).toEqual([])
    expect(sessionStorage.getItem(draftStorageKey(41))).toBeNull()

    sessionStorage.setItem(
      draftStorageKey(41),
      JSON.stringify([{ examQuestionId: 102, selectedOptionIds: [9999] }]),
    )
    expect(loadPendingAnswers(makeState())).toEqual([])
    expect(sessionStorage.getItem(draftStorageKey(41))).toBeNull()
  })
})
