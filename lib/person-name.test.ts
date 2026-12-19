import { describe, expect, it } from 'vitest'
import { tidyPersonName } from './person-name'

describe('tidyPersonName', () => {
  it('turns a dot between a word and an initial into a space', () => {
    expect(tidyPersonName('JOHN SAMUEL.J')).toBe('JOHN SAMUEL J')
    expect(tidyPersonName('NAVITHA.U')).toBe('NAVITHA U')
    expect(tidyPersonName('VIDHYA DHARANI.P')).toBe('VIDHYA DHARANI P')
    expect(tidyPersonName('LAKSHMI BHARATHI.P')).toBe('LAKSHMI BHARATHI P')
  })

  it('does the same for the thirteen names that were fixed in the database', () => {
    const before = [
      'BALA BRIDGET.R',
      'HARIHARA SUTHAN.G',
      'JAISHNAVI P.M',
      'SANTHANALAKSHMI.M',
      'VIDHYA DHARANI.P',
      'NAVITHA.U',
      'AASHNI.L',
      'JESINTHA RADEEN.S',
      'LAKSHMI BHARATHI.P',
      'JOHN SAMUEL.J',
      'AYYAMMAL.L',
      'ESAKKIAMMAL.K',
      'NAGAVARSHINI.S',
    ]
    expect(before.map(tidyPersonName)).toEqual([
      'BALA BRIDGET R',
      'HARIHARA SUTHAN G',
      'JAISHNAVI P M',
      'SANTHANALAKSHMI M',
      'VIDHYA DHARANI P',
      'NAVITHA U',
      'AASHNI L',
      'JESINTHA RADEEN S',
      'LAKSHMI BHARATHI P',
      'JOHN SAMUEL J',
      'AYYAMMAL L',
      'ESAKKIAMMAL K',
      'NAGAVARSHINI S',
    ])
  })

  it('separates two initials written with a dot between them', () => {
    expect(tidyPersonName('JAISHNAVI P.M')).toBe('JAISHNAVI P M')
    expect(tidyPersonName('RAJA.S.K')).toBe('RAJA S K')
  })

  it('keeps a dot that closes the last initial', () => {
    expect(tidyPersonName('JOHN SAMUEL.J.')).toBe('JOHN SAMUEL J.')
    expect(tidyPersonName('RAJA.S.K.')).toBe('RAJA S K.')
  })

  it('works when the initial is not last, and in lower or mixed case', () => {
    expect(tidyPersonName('SAMUEL.J RAJ')).toBe('SAMUEL J RAJ')
    expect(tidyPersonName('Asha.k')).toBe('Asha k')
    expect(tidyPersonName("Anna-Marie.S O'Neil")).toBe("Anna-Marie S O'Neil")
  })

  it('leaves initials written the usual way alone', () => {
    expect(tidyPersonName('A.K. KUMAR')).toBe('A.K. KUMAR')
    expect(tidyPersonName('S. SIVA')).toBe('S. SIVA')
    expect(tidyPersonName('K. P. RAMAN')).toBe('K. P. RAMAN')
    expect(tidyPersonName('S.')).toBe('S.')
  })

  it('leaves a dot before a longer word alone: it is not an initial', () => {
    expect(tidyPersonName('S.SIVA')).toBe('S.SIVA')
    expect(tidyPersonName('RAJ.KUMAR')).toBe('RAJ.KUMAR')
    expect(tidyPersonName('A.K.KUMAR')).toBe('A.K.KUMAR')
    expect(tidyPersonName('DR.JOHN')).toBe('DR.JOHN')
  })

  it('does not touch names without dots, spacing or case', () => {
    expect(tidyPersonName('JOHN SAMUEL J')).toBe('JOHN SAMUEL J')
    expect(tidyPersonName('Asha  Rani')).toBe('Asha  Rani')
    expect(tidyPersonName('')).toBe('')
    expect(tidyPersonName('விஜய்')).toBe('விஜய்')
  })

  it('is idempotent: tidying a tidied name changes nothing', () => {
    for (const name of ['JOHN SAMUEL.J', 'JAISHNAVI P.M', 'RAJA.S.K.', 'A.K. KUMAR', 'S.SIVA']) {
      const once = tidyPersonName(name)
      expect(tidyPersonName(once)).toBe(once)
    }
  })
})
