import { describe, expect, it } from 'vitest'
import { activityDraft, activityLines, parseActivity } from './draft'

describe('parseActivity', () => {
  it('reads the counts from the database', () => {
    expect(
      parseActivity({
        attendanceMarks: 24,
        attendanceStudents: 12,
        attendanceCourses: ['Python', 'Java'],
        scoresEntered: 3,
      }),
    ).toMatchObject({
      attendanceMarks: 24,
      attendanceStudents: 12,
      attendanceCourses: ['Python', 'Java'],
      scoresEntered: 3,
    })
  })

  it('treats missing, negative or malformed values as nothing', () => {
    expect(parseActivity(null)).toMatchObject({ attendanceMarks: 0, attendanceCourses: [] })
    expect(parseActivity([])).toMatchObject({ studentsAdded: 0 })
    expect(
      parseActivity({ studentsAdded: -2, paymentsRecorded: 'x', attendanceCourses: ['', 4, 'Python'] }),
    ).toMatchObject({ studentsAdded: 0, paymentsRecorded: 0, attendanceCourses: ['Python'] })
  })
})

describe('activityLines', () => {
  it('says what was done in plain words, attendance first', () => {
    expect(
      activityLines(
        parseActivity({
          attendanceMarks: 30,
          attendanceStudents: 24,
          attendanceCourses: ['Python', 'Full Stack'],
          studentsAdded: 1,
          studentsUpdated: 2,
          paymentsRecorded: 3,
          assessmentsCreated: 1,
          scoresEntered: 18,
          materialsAdded: 2,
          certificatesIssued: 1,
        }),
      ),
    ).toEqual([
      'Marked attendance for 24 students (Python, Full Stack)',
      'Added 1 new student',
      'Updated 2 student records',
      'Recorded 3 payments',
      'Created 1 assessment',
      'Entered 18 scores',
      'Uploaded 2 course materials',
      'Issued 1 certificate',
    ])
  })

  it('copes with attendance marks that name no student or course', () => {
    expect(activityLines(parseActivity({ attendanceMarks: 2 }))).toEqual(['Marked attendance for students'])
  })

  it('has nothing to say about a quiet day', () => {
    expect(activityLines(parseActivity({}))).toEqual([])
  })
})

describe('activityDraft', () => {
  it('turns the lines into bullets and leaves a bullet for the rest of the day', () => {
    expect(activityDraft(parseActivity({ studentsAdded: 2, paymentsRecorded: 1 }))).toBe(
      '- Added 2 new students\n- Recorded 1 payment\n- ',
    )
  })

  it('starts empty when nothing happened in the app', () => {
    expect(activityDraft(parseActivity({}))).toBe('')
  })
})
