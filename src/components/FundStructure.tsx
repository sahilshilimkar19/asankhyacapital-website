import { ScrollReveal } from './ScrollReveal'
import { srItem } from '../hooks/useInView'
import { FactTable } from './FactTable'
import s from './FundStructure.module.css'

const FACTS = [
  { label: 'Classification', value: 'Category III AIF' },
  { label: 'Capital contribution', value: '100% upfront' },
  { label: 'NAV frequency', value: 'Monthly' },
  { label: 'Mandate', value: 'Sector-agnostic, multi-asset' },
  { label: 'Full terms', value: 'Released in the PPM, after qualification' },
] as const

export function FundStructure() {
  return (
    <section className={s.structure} aria-label="Structure at a glance">
      <ScrollReveal group className={`container ${s.cols}`}>
        <div {...srItem(0)}>
          <p className="eyebrow">Structure at a Glance</p>
          <FactTable rows={FACTS} className={s.table} />
        </div>
        <div className={s.card} {...srItem(1)}>
          <h3>Who this is for</h3>
          <p className={s.spaced}>
            Investors with a long-term investment horizon, a tolerance for market volatility
            and an understanding of the risks associated with alternative investments. Bharat
            Growth Fund is designed for investors who value disciplined, research-driven
            capital allocation and seek exposure to opportunities across listed equities,
            pre-IPO investments, and other permitted investment avenues.
          </p>
          <h3>What this is not</h3>
          <p>
            Bharat Growth Fund is not a guaranteed-return investment or a conventional mutual
            fund. It is a privately placed Category III AIF involving market, liquidity and
            investment risks, with its investment strategy, terms, expenses and redemption
            provisions governed by the Placement Memorandum and applicable regulations.
          </p>
        </div>
      </ScrollReveal>
    </section>
  )
}
