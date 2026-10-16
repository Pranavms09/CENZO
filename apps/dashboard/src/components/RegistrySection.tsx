import React, { useState, useMemo } from 'react';
import { Search, PlusCircle, Check, Copy, Zap, Code2, Globe } from 'lucide-react';
import { ServiceItem } from '../types';
import { shortAddress, formatUsdc, formatUsdcClean } from '../utils/format';

interface RegistrySectionProps {
  services: (ServiceItem & { success_pct?: number })[];
  onRegisterService: (newService: ServiceItem & { success_pct?: number }) => void;
  onOpenSchema: (service: ServiceItem) => void;
  onTriggerTest?: (service: ServiceItem) => void;
}

export const RegistrySection: React.FC<RegistrySectionProps> = ({
  services,
  onRegisterService,
  onOpenSchema,
  onTriggerTest
}) => {
  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All categories');
  const [maxPriceUsdc, setMaxPriceUsdc] = useState('0.010');
  const [appliedFilters, setAppliedFilters] = useState({
    query: '',
    category: 'All categories',
    maxPrice: 0.010
  });

  // Seller console form state
  const [formName, setFormName] = useState('custom-scraper');
  const [formCategory, setFormCategory] = useState<'scraping' | 'data' | 'inference'>('scraping');
  const [formPriceUsdc, setFormPriceUsdc] = useState('0.005');
  const [formEndpoint, setFormEndpoint] = useState('https://custom-scraper.example.com/scrape');
  const [formPayTo, setFormPayTo] = useState('0x7777777777777777777777777777777777777777');
  const [formSchema, setFormSchema] = useState('{ "page": "integer" } → { "items": "array" }');
  const [formDescription, setFormDescription] = useState('Custom decentralized web data extraction service');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleSearch = () => {
    setAppliedFilters({
      query: searchQuery.trim().toLowerCase(),
      category: selectedCategory,
      maxPrice: parseFloat(maxPriceUsdc) || 9999
    });
  };

  const filteredServices = useMemo(() => {
    return services.filter(s => {
      // Category filter
      if (appliedFilters.category !== 'All categories') {
        if (s.category.toLowerCase() !== appliedFilters.category.toLowerCase()) return false;
      }
      // Price filter
      const priceUsdc = parseFloat(formatUsdc(s.price_units));
      if (priceUsdc > appliedFilters.maxPrice) return false;
      // Search query
      if (appliedFilters.query) {
        const q = appliedFilters.query;
        const match = 
          s.name.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          s.endpoint.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [services, appliedFilters]);

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formEndpoint.trim() || !formPayTo.trim()) return;

    const units = Math.round((parseFloat(formPriceUsdc) || 0.005) * 1_000_000).toString();

    // Parse simple or nested schema
    let inSchema: Record<string, unknown> = { type: 'object', properties: { input: { type: 'string' } } };
    let outSchema: Record<string, unknown> = { type: 'object', properties: { result: { type: 'string' } } };

    if (formSchema.includes('→')) {
      const [inPart, outPart] = formSchema.split('→').map(p => p.trim());
      inSchema = { type: 'object', description: inPart };
      outSchema = { type: 'object', description: outPart };
    }

    const newService: ServiceItem & { success_pct?: number } = {
      id: formName.toLowerCase().replace(/\s+/g, '-'),
      seller_id: formName.toLowerCase().replace(/\s+/g, '-'),
      name: formName,
      description: formDescription,
      category: formCategory,
      endpoint: formEndpoint,
      method: formCategory === 'inference' ? 'POST' : 'GET',
      price_units: units,
      network: 'eip155:84532',
      asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
      pay_to: formPayTo,
      success_pct: 99,
      input_schema: inSchema,
      output_schema: outSchema
    };

    onRegisterService(newService);

    // Reset console with fresh suggestions
    setFormName('nlp-parser');
    setFormCategory('inference');
    setFormPriceUsdc('0.008');
    setFormEndpoint('https://nlp-parser.example.com/parse');
    setFormPayTo('0x8888888888888888888888888888888888888888');
    setFormSchema('{ "query": "string" } → { "entities": "array" }');
    setFormDescription('Neural entity extraction and semantic parser');
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <section id="registry" className="row">
      {/* Service Marketplace */}
      <div className="card" style={{ flex: '999 1 640px', minWidth: 0 }}>
        <div className="eyebrow">1 · Registry</div>
        <h2 className="h2">Service marketplace</h2>
        <p className="sub">
          Sellers list services. Buyers search by category and price, here or through the HTTP API.
        </p>

        {/* Filter Toolbar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '18px', alignItems: 'flex-end' }}>
          <div style={{ flex: '2 1 200px' }}>
            <label htmlFor="q">Search</label>
            <input 
              id="q" 
              className="field" 
              type="text" 
              placeholder="e.g. scraper, currency, summary"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSearch()}
            />
          </div>

          <div style={{ flex: '1 1 150px' }}>
            <label htmlFor="cat">Category</label>
            <select 
              id="cat" 
              className="field"
              value={selectedCategory}
              onChange={e => {
                setSelectedCategory(e.target.value);
                setAppliedFilters(prev => ({ ...prev, category: e.target.value }));
              }}
            >
              <option value="All categories">All categories</option>
              <option value="Scraping">Scraping</option>
              <option value="Data">Data</option>
              <option value="Inference">Inference</option>
            </select>
          </div>

          <div style={{ flex: '1 1 150px' }}>
            <label htmlFor="mp">Max price (USDC)</label>
            <input 
              id="mp" 
              className="field mono" 
              type="text" 
              value={maxPriceUsdc}
              onChange={e => setMaxPriceUsdc(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSearch()}
            />
          </div>

          <button className="btn" type="button" onClick={handleSearch}>
            Search
          </button>
        </div>

        {/* Services Table */}
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>Service</th>
                <th>Category</th>
                <th>Price / call</th>
                <th>Network</th>
                <th>payTo</th>
                <th>Schema</th>
                <th>Success</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody id="services">
              {filteredServices.map(s => {
                const path = s.endpoint ? new URL(s.endpoint).pathname : `/${s.id}`;
                const priceFormatted = formatUsdcClean(s.price_units);
                const successRate = s.success_pct !== undefined ? `${s.success_pct}%` : '95%';

                return (
                  <tr key={s.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{s.name}</div>
                      <div className="mono" style={{ fontSize: '12px', color: 'var(--text-sub)' }}>
                        {path}
                      </div>
                    </td>
                    <td>
                      <span className="badge b-cat" style={{ textTransform: 'capitalize' }}>
                        {s.category}
                      </span>
                    </td>
                    <td className="num mono">
                      {priceFormatted}
                    </td>
                    <td className="mono" style={{ fontSize: '13px' }}>
                      {s.network || 'eip155:84532'}
                    </td>
                    <td className="mono" style={{ fontSize: '13px' }}>
                      <span title={s.pay_to}>
                        {shortAddress(s.pay_to)}
                      </span>
                      <button
                        onClick={() => handleCopy(s.pay_to, s.id)}
                        className="btn2"
                        style={{ minHeight: '22px', padding: '2px 5px', marginLeft: '6px', border: 'none', background: 'transparent' }}
                        title="Copy payment address"
                      >
                        {copiedKey === s.id ? <Check size={11} color="#10B981" /> : <Copy size={11} color="var(--text-sub)" />}
                      </button>
                    </td>
                    <td>
                      <button 
                        onClick={() => onOpenSchema(s)}
                        className="btn2"
                        style={{ minHeight: '28px', padding: '2px 8px', fontSize: '12px', border: 'none', color: 'var(--primary)', textDecoration: 'underline' }}
                      >
                        in / out JSON
                      </button>
                    </td>
                    <td className="num" style={{ fontWeight: 700 }}>
                      {successRate}
                    </td>
                    <td>
                      {onTriggerTest && (
                        <button
                          className="btn2"
                          style={{ minHeight: '28px', padding: '3px 9px', fontSize: '12px' }}
                          onClick={() => onTriggerTest(s)}
                          title="Open in live 402 testbench"
                        >
                          <Zap size={12} color="var(--primary)" />
                          Test
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mono" style={{ margin: '14px 0 0', fontSize: '13px', color: 'var(--text-sub)' }}>
          API: GET /services?category={appliedFilters.category !== 'All categories' ? appliedFilters.category.toLowerCase() : 'all'}&amp;maxPrice={appliedFilters.maxPrice}
        </div>
      </div>

      {/* Seller Console */}
      <div className="card" style={{ flex: '1 1 340px', minWidth: 0 }}>
        <div className="eyebrow">Seller console</div>
        <h3 className="h3">List a service</h3>

        <form onSubmit={handleRegister} className="flexcol" style={{ marginTop: '16px' }}>
          <div>
            <label htmlFor="f1">Name</label>
            <input 
              id="f1" 
              className="field" 
              type="text" 
              value={formName} 
              onChange={e => setFormName(e.target.value)}
              required
            />
          </div>

          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 140px' }}>
              <label htmlFor="f2">Category</label>
              <select 
                id="f2" 
                className="field" 
                value={formCategory} 
                onChange={e => setFormCategory(e.target.value as any)}
              >
                <option value="scraping">Scraping</option>
                <option value="data">Data</option>
                <option value="inference">Inference</option>
              </select>
            </div>

            <div style={{ flex: '1 1 140px' }}>
              <label htmlFor="f3">Price (USDC)</label>
              <input 
                id="f3" 
                className="field mono" 
                type="text" 
                value={formPriceUsdc} 
                onChange={e => setFormPriceUsdc(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="f4">Endpoint URL</label>
            <input 
              id="f4" 
              className="field mono" 
              type="text" 
              value={formEndpoint} 
              onChange={e => setFormEndpoint(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="f5">payTo address</label>
            <input 
              id="f5" 
              className="field mono" 
              type="text" 
              value={formPayTo} 
              onChange={e => setFormPayTo(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="f6">Input / output JSON Schema</label>
            <textarea 
              id="f6" 
              className="field mono" 
              rows={3} 
              value={formSchema} 
              onChange={e => setFormSchema(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="f7">Description</label>
            <input 
              id="f7" 
              className="field" 
              type="text" 
              value={formDescription} 
              onChange={e => setFormDescription(e.target.value)}
              required
            />
          </div>

          <button className="btn" type="submit" style={{ marginTop: '4px' }}>
            <PlusCircle size={16} />
            Register service
          </button>
        </form>
      </div>
    </section>
  );
};
