// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import {
  CertificateArtwork,
  DEFAULT_CERTIFICATE_SKILLS,
  certificateDensity,
  formatCertificateDate,
  type CertificateArtworkProps,
} from '@/modules/certificates/components/CertificateArtwork'
import { SEAL_TEXT } from '@/modules/certificates/components/CertificateSeal'

afterEach(cleanup)

const props: CertificateArtworkProps = {
  studentName: 'Bala Dinisha B',
  courseName: 'Professional Course',
  startDate: '2026-03-27',
  endDate: '2026-07-16',
  issueDate: '2026-07-23',
  certificateId: 'TAI-2026-1045',
  skills: ['Project Development', 'Data Analysis', 'Team Collaboration', 'Problem Solving'],
  directorName: 'Selva Prakash',
  trainerName: 'Thavasilingam',
}

const sheet = (container: HTMLElement) => container.querySelector('.ttk-certificate') as HTMLElement

describe('certificate artwork', () => {
  it('prints the holder, course, company, dates and number', () => {
    const { container } = render(<CertificateArtwork {...props} qrCode="data:image/png;base64,qr" />)
    const paper = sheet(container)
    expect(paper).toHaveTextContent('CERTIFICATE OF')
    expect(paper).toHaveTextContent('COMPLETION')
    expect(within(paper).getByText('Bala Dinisha B')).toBeInTheDocument()
    expect(paper).toHaveTextContent(
      'has successfully completed the Professional Course Program at ThoorigAI Infotech LLP from 27 Mar 2026 to 16 Jul 2026.',
    )
    expect(within(paper).getByText('Certificate No.').nextSibling).toHaveTextContent('TAI-2026-1045')
    expect(within(paper).getByText('Date of issue').nextSibling).toHaveTextContent('23 Jul 2026')
    // No caption and no bullets: the QR and the list stand on their own.
    expect(paper).not.toHaveTextContent(/scan to verify/i)
    expect(paper).not.toHaveTextContent('•')
  })

  it('words the sentence for a certificate with only an end date, or no dates', () => {
    const { container, rerender } = render(<CertificateArtwork {...props} startDate={null} />)
    expect(sheet(container)).toHaveTextContent('at ThoorigAI Infotech LLP on 16 Jul 2026.')
    rerender(<CertificateArtwork {...props} startDate={null} endDate={null} />)
    expect(sheet(container)).toHaveTextContent('at ThoorigAI Infotech LLP.')
  })

  it('lists the skills, or the standard four when none are recorded', () => {
    const { container, rerender } = render(<CertificateArtwork {...props} skills={['Python', 'SQL', 'Git']} />)
    expect([...sheet(container).querySelectorAll('.skills-list li')].map((li) => li.textContent)).toEqual([
      'Python',
      'SQL',
      'Git',
    ])
    rerender(<CertificateArtwork {...props} skills={[]} />)
    expect([...sheet(container).querySelectorAll('.skills-list li')].map((li) => li.textContent)).toEqual([
      ...DEFAULT_CERTIFICATE_SKILLS,
    ])
  })

  it('shows the QR, keeps a blank slot, or leaves the QR out', () => {
    const { container, rerender } = render(<CertificateArtwork {...props} qrCode="data:image/png;base64,qr" />)
    expect(screen.getByAltText('Scan to verify this certificate')).toHaveAttribute('src', 'data:image/png;base64,qr')
    rerender(<CertificateArtwork {...props} qrCode={null} />)
    expect(container.querySelector('.cert-qr .cert-qr-blank')).toBeInTheDocument()
    expect(screen.queryByAltText('Scan to verify this certificate')).not.toBeInTheDocument()
    rerender(<CertificateArtwork {...props} qrCode={undefined} />)
    expect(container.querySelector('.cert-qr')).toBeNull()
  })

  it('places the signature images, and leaves the space empty without them', () => {
    const { rerender } = render(
      <CertificateArtwork
        {...props}
        directorSignature="data:image/png;base64,d"
        trainerSignature="data:image/png;base64,t"
      />,
    )
    expect(screen.getByAltText('Signature of Selva Prakash')).toHaveAttribute('src', 'data:image/png;base64,d')
    expect(screen.getByAltText('Signature of Thavasilingam')).toHaveAttribute('src', 'data:image/png;base64,t')
    rerender(<CertificateArtwork {...props} />)
    expect(screen.queryByAltText(/Signature of/)).not.toBeInTheDocument()
    expect(screen.getByText('Director')).toBeInTheDocument()
    expect(screen.getByText('Trainer')).toBeInTheDocument()
  })

  it('draws the seal from the company stamp, and hides it from assistive technology', () => {
    const { container } = render(<CertificateArtwork {...props} />)
    const seal = container.querySelector('svg.seal') as SVGElement
    expect(seal).toHaveAttribute('aria-hidden', 'true')
    for (const line of [SEAL_TEXT.top, SEAL_TEXT.bottom, ...SEAL_TEXT.centre]) {
      expect(seal).toHaveTextContent(line)
    }
    expect(SEAL_TEXT.top).toBe('THOORIGAI INFOTECH LLP')
  })

  it('colours the seal with SVG attributes, never CSS classes, so the PDF download draws it', () => {
    // html-to-image does not carry CSS rules onto SVG children: a class-styled seal came out as a black disc.
    const { container } = render(<CertificateArtwork {...props} />)
    const seal = container.querySelector('svg.seal') as SVGElement
    const classed = [...seal.querySelectorAll('[class]')]
    expect(classed).toHaveLength(0)

    // The gold is one gradient defined inside the seal, and the edge, lettering and rings all point at it.
    const gradient = seal.querySelector('linearGradient') as SVGElement
    expect(gradient.id).not.toBe('')
    const goldFilled = [...seal.querySelectorAll(`[fill="url(#${gradient.id})"]`)]
    expect(goldFilled.length).toBeGreaterThan(3)
    expect(seal.querySelector('polygon')).toHaveAttribute('fill', `url(#${gradient.id})`)
    // The enamel is navy: the seal's disc is filled from a gradient defined in the same svg, not left to default to black.
    const enamel = seal.querySelector('circle') as SVGElement
    const enamelId = enamel.getAttribute('fill')?.match(/url\(#(.+)\)/)?.[1] as string
    expect(seal.querySelector(`radialGradient[id="${enamelId}"]`)).not.toBeNull()
  })

  it('gives each copy its own SVG ids, since the preview and the print copy are on the page together', () => {
    const { container } = render(
      <>
        <CertificateArtwork {...props} />
        <CertificateArtwork {...props} />
      </>,
    )
    const ids = [...container.querySelectorAll('svg [id]')].map((el) => el.id)
    expect(ids.length).toBeGreaterThan(10)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('formats dates without a time-zone shift, and shows a dash for a missing one', () => {
    expect(formatCertificateDate('2026-03-01')).toBe('01 Mar 2026')
    expect(formatCertificateDate(null)).toBe('—')
    expect(formatCertificateDate('not a date')).toBe('—')
  })
})

describe('certificate density', () => {
  const four = ['a', 'b', 'c', 'd']
  const many = (n: number) => Array.from({ length: n }, (_, i) => `Skill ${i}`)

  it('keeps the roomy layout for an ordinary certificate', () => {
    expect(certificateDensity('Bala Dinisha B', 'Professional Course', four)).toBe(0)
    expect(certificateDensity('Bala Dinisha B', 'Full Stack Web Development', four)).toBe(0)
    expect(certificateDensity('', '', [])).toBe(0)
  })

  it('trims the lower half a little for one line over, and keeps the title and name as they are', () => {
    expect(certificateDensity('Bala Dinisha B', 'Professional Course', many(5))).toBe(1)
    expect(certificateDensity('Bala Dinisha B', 'Advanced Data Science and Machine Learning', four)).toBe(1)
  })

  it('sets a long name, or several extra lines, compact', () => {
    expect(certificateDensity('Venkatasubramanian Ramanathan Iyer', 'Professional Course', four)).toBe(2)
    expect(certificateDensity('Bala Dinisha B', 'Professional Course', many(8))).toBe(2)
  })

  it('sets the longest of everything tight', () => {
    const name = 'Venkatasubramanian Ramanathan Iyer Subramaniam Krishnamurthy Natarajan'
    const course =
      'Advanced Professional Certification Programme in Data Science, Machine Learning and Cloud Deployment'
    expect(certificateDensity(name, course, many(8))).toBe(3)
  })

  it('is written on the sheet for the stylesheet to use', () => {
    const { container } = render(<CertificateArtwork {...props} skills={many(5)} />)
    expect(sheet(container)).toHaveAttribute('data-density', '1')
  })
})
