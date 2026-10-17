import React from 'react';

export type Lang = 'en' | 'hi';

/** English (default) / हिन्दी switch for the result panel. */
export const LangToggle: React.FC<{ lang: Lang; onChange: (l: Lang) => void }> = ({ lang, onChange }) => (
  <span role="group" aria-label="Result language" style={{ display: 'inline-flex', gap: '4px' }}>
    <button type="button" id="lang-en" className={lang === 'en' ? 'btn-primary' : 'schema-accordion-btn'} aria-pressed={lang === 'en'} onClick={() => onChange('en')}>English</button>
    <button type="button" id="lang-hi" className={lang === 'hi' ? 'btn-primary' : 'schema-accordion-btn'} aria-pressed={lang === 'hi'} onClick={() => onChange('hi')}>हिन्दी</button>
  </span>
);

/**
 * Books pipeline result. English shows the facts the agent bought (scraped title, price, rating, FX conversion);
 * Hindi shows the paid summary from the summarize-hi seller. Nothing is machine-translated here.
 */
export const BooksResult: React.FC<{ result: any; lang: Lang }> = ({ result, lang }) => {
  const books: any[] = Array.isArray(result?.books) ? result.books : [];
  const hindi: string | null = result?.summary_hi ?? (books.map(b => b?.summary_hi).filter(Boolean).join('\n\n') || null);
  if (lang === 'hi') {
    return <div id="wf-result-text" className="explanation-box" lang="hi" style={{ whiteSpace: 'pre-wrap' }}>{hindi ?? 'कोई हिन्दी सारांश नहीं मिला।'}</div>;
  }
  if (!books.length) return <div id="wf-result-text" className="explanation-box">No books were returned.</div>;
  return (
    <div id="wf-result-text" className="explanation-box" lang="en" style={{ whiteSpace: 'pre-wrap' }}>
      {books.map((b, i) => {
        const conv = b.converted ? `, about ${b.converted.currency} ${b.converted.amount}` : '';
        return <div key={i}>{`${i + 1}. "${b.title}": ${b.price?.currency} ${b.price?.amount}${conv}, rating ${b.rating} of 5.`}</div>;
      })}
      {result?.rate != null && <div className="stat-sub">FX rate {result.currency?.base}→{result.currency?.quote}: {result.rate} (paid FX step).</div>}
      <div className="stat-sub">English shows the scraped facts; switch to हिन्दी for the paid summary.</div>
    </div>
  );
};

export const STOCK_TEXT: Record<Lang, Record<string, string>> = {
  en: {
    disclaimer: 'Screening output from historical prices. Not investment advice.', source: 'Data source', asOf: 'as of',
    passed: 'tickers passed the filters; ranked by', of: 'of', screen: 'Affordable + steady growth screen',
    ticker: 'Ticker', closeUsd: 'Last close (USD)', closeInr: 'Last close (INR)', ret: '1y return', vol: 'Volatility', dd: 'Max drawdown', window: 'Window',
    inrNote: 'INR column = USD close × the USD→INR rate returned by the paid FX step',
  },
  hi: {
    disclaimer: 'ऐतिहासिक कीमतों पर आधारित स्क्रीनिंग। यह निवेश सलाह नहीं है।', source: 'डेटा स्रोत', asOf: 'तिथि',
    passed: 'टिकर फ़िल्टर में पास हुए; क्रम का आधार', of: 'में से', screen: 'किफ़ायती + स्थिर वृद्धि स्क्रीन',
    ticker: 'टिकर', closeUsd: 'अंतिम बंद भाव (USD)', closeInr: 'अंतिम बंद भाव (INR)', ret: '1 वर्ष रिटर्न', vol: 'अस्थिरता', dd: 'अधिकतम गिरावट', window: 'अवधि',
    inrNote: 'INR कॉलम = USD बंद भाव × भुगतान किए गए FX चरण की USD→INR दर',
  },
};
