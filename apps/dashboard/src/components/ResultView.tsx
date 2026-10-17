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
 * Books pipeline result: every returned book with its scraped facts, the FX conversion, and the paid Hindi summary
 * under a toggle (open by default in हिन्दी mode). Nothing is machine-translated here.
 */
export const BooksResult: React.FC<{ result: any; lang: Lang }> = ({ result, lang }) => {
  const books: any[] = Array.isArray(result?.books) ? result.books : [];
  const quote = result?.currency?.quote ?? 'quote';
  const base = result?.currency?.base ?? 'base';
  if (!books.length) return <div id="wf-result-text" className="explanation-box">{lang === 'hi' ? 'कोई किताब नहीं मिली।' : 'No books were returned.'}</div>;
  return (
    <div id="wf-result-text" style={{ marginTop: '8px' }}>
      {result?.source && <div id="wf-result-source" className="stat-sub">Source: <strong>{result.source}</strong>{result?.rate != null && <> · FX {base}→{quote} {result.rate} (paid FX step)</>}</div>}
      <table className="data-table" id="wf-books-table">
        <thead><tr><th>#</th><th>Title</th><th>Rating</th><th>Price ({base})</th><th>Price ({quote})</th></tr></thead>
        <tbody>
          {books.map((b, i) => (
            <React.Fragment key={i}>
              <tr data-book={i}>
                <td className="mono-text">{i + 1}</td>
                <td style={{ whiteSpace: 'normal' }}>{b.url ? <a href={b.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>{b.title}</a> : b.title}</td>
                <td className="mono-text">{b.rating} / 5</td>
                <td className="mono-text">{b.price?.amount}</td>
                <td className="mono-text">{b.converted ? b.converted.amount : '—'}</td>
              </tr>
              {b.summary_hi && (
                <tr><td></td><td colSpan={4}>
                  <details key={lang} open={lang === 'hi'}><summary className="stat-sub" style={{ cursor: 'pointer' }}>Hindi summary</summary>
                    <div lang="hi" style={{ whiteSpace: 'pre-wrap', marginTop: '4px' }}>{b.summary_hi}</div></details>
                </td></tr>
              )}
            </React.Fragment>
          ))}
        </tbody>
      </table>
      {result?.summary_hi && (
        <details key={lang} open={lang === 'hi'} style={{ marginTop: '8px' }}><summary className="stat-sub" style={{ cursor: 'pointer' }}>Hindi summary (all books)</summary>
          <div lang="hi" className="explanation-box" style={{ whiteSpace: 'pre-wrap' }}>{result.summary_hi}</div></details>
      )}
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
