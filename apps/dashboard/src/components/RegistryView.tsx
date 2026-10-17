import React, { useState, useMemo } from 'react';
import { Search, Code2, Globe, Tag, ChevronDown, ChevronUp, Copy, Check } from 'lucide-react';
import { ServiceItem } from '../types';
import { formatUsdc, shortAddress, EXPLORER_ADDR_BASE } from '../utils/format';
import { SpecularButton } from './SpecularButton';

interface RegistryViewProps {
  services: ServiceItem[];
  onTriggerTest?: (service: ServiceItem) => void;
}

export const RegistryView: React.FC<RegistryViewProps> = ({ services, onTriggerTest }) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [maxPriceUnits, setMaxPriceUnits] = useState<number>(100000);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedSchemaId, setExpandedSchemaId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filteredServices = useMemo(() => {
    return services.filter(service => {
      if (selectedCategory !== 'all' && service.category !== selectedCategory) return false;
      if (Number(service.price_units) > maxPriceUnits) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          service.name.toLowerCase().includes(q) ||
          service.description.toLowerCase().includes(q) ||
          service.id.toLowerCase().includes(q) ||
          service.seller_id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [services, selectedCategory, maxPriceUnits, searchQuery]);

  const toggleSchema = (id: string) => {
    setExpandedSchemaId(prev => (prev === id ? null : id));
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div>
      {/* Search & Category Filter Controls */}
      <div className="filter-bar">
        <div className="filter-group">
          {/* Category Tabs */}
          {['all', 'data', 'scraping', 'inference'].map(cat => (
            <button
              key={cat}
              id={`cat-filter-${cat}`}
              onClick={() => setSelectedCategory(cat)}
              className="schema-accordion-btn"
              style={{
                backgroundColor: selectedCategory === cat ? 'var(--primary)' : 'var(--bg-tertiary)',
                color: selectedCategory === cat ? '#ffffff' : 'var(--text-secondary)',
                borderColor: selectedCategory === cat ? 'var(--primary)' : 'var(--border-subtle)',
                fontWeight: 600,
                textTransform: 'capitalize',
              }}
            >
              {cat === 'all' ? 'All Categories' : cat}
            </button>
          ))}

          {/* Max Price Slider */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: '12px', fontSize: '0.8rem' }}>
            <span style={{ color: 'var(--text-muted)' }}>Max Price:</span>
            <input 
              id="max-price-slider"
              type="range" 
              min="1000" 
              max="100000" 
              step="1000"
              value={maxPriceUnits} 
              onChange={e => setMaxPriceUnits(Number(e.target.value))}
              style={{ width: '110px', accentColor: 'var(--primary)' }}
            />
            <span className="mono-text" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
              ${formatUsdc(maxPriceUnits)}
            </span>
          </div>
        </div>

        <div style={{ position: 'relative' }}>
          <input 
            id="registry-search-input"
            type="text" 
            className="search-input" 
            placeholder="Search service, name, seller..." 
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '28px', width: '240px' }}
          />
          <Search size={13} style={{ position: 'absolute', left: '9px', top: '10px', color: 'var(--text-muted)' }} />
        </div>
      </div>

      {/* Services Grid */}
      <div className="services-grid">
        {filteredServices.length === 0 ? (
          <div style={{ gridColumn: '1 / -1' }}>
            <div className="empty-state">
              <div className="empty-state-icon">🔍</div>
              <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                No registered services found
              </div>
              <p style={{ marginTop: '4px', fontSize: '0.85rem' }}>
                Try adjusting the max price slider or clearing search filters.
              </p>
            </div>
          </div>
        ) : (
          filteredServices.map(service => {
            const isExpanded = expandedSchemaId === service.id;
            const payToKey = `payto-${service.id}`;
            return (
              <div key={service.id} className="service-card">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span className="service-category-badge">{service.category}</span>
                    <span style={{ 
                      fontSize: '0.72rem', 
                      fontFamily: 'var(--font-mono)', 
                      padding: '2px 8px', 
                      borderRadius: '4px', 
                      background: 'var(--bg-tertiary)',
                      color: 'var(--text-muted)' 
                    }}>
                      {service.method} {service.id}
                    </span>
                  </div>

                  <h3 className="service-card-title">{service.name}</h3>
                  <p className="service-desc">{service.description}</p>
                </div>

                <div>
                  <div className="service-meta-row">
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                      Settlement Price
                    </span>
                    <div style={{ textAlign: 'right' }}>
                      <span className="service-price-tag">${formatUsdc(service.price_units)}</span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block' }}>
                        {service.price_units} units (USDC)
                      </span>
                    </div>
                  </div>

                  <div className="service-meta-row" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Pay To:</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} className="mono-text">
                      <a 
                        href={`${EXPLORER_ADDR_BASE}${service.pay_to}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tx-link"
                        title={service.pay_to}
                      >
                        {shortAddress(service.pay_to)}
                      </a>
                      <button 
                        onClick={() => copyToClipboard(service.pay_to, payToKey)}
                        className="copy-btn"
                        title="Copy PayTo Address"
                        aria-label="Copy PayTo address"
                      >
                        {copiedKey === payToKey ? <Check size={11} color="#10b981" /> : <Copy size={11} />}
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '14px', gap: '8px' }}>
                    <button 
                      id={`schema-btn-${service.id}`}
                      onClick={() => toggleSchema(service.id)} 
                      className="schema-accordion-btn"
                      title="Inspect Schema"
                    >
                      <Code2 size={13} />
                      {isExpanded ? 'Hide Schemas' : 'Inspect Schemas'}
                      {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    </button>

                    {onTriggerTest && (
                      <SpecularButton 
                        id={`test-service-btn-${service.id}`}
                        onClick={() => onTriggerTest(service)}
                        size="sm"
                        radius={10}
                        tint="#10b981"
                        tintOpacity={0.12}
                        lineColor="#34d399"
                        baseColor="#12151a"
                        glow={1.1}
                      >
                        <Globe size={13} />
                        Test Call
                      </SpecularButton>
                    )}
                  </div>

                  {/* Expandable JSON Schema Viewer */}
                  {isExpanded && (
                    <div style={{ marginTop: '12px' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 600 }}>
                        INPUT SCHEMA (Strict Ajv)
                      </div>
                      <pre className="schema-viewer-pre">
                        {JSON.stringify(service.input_schema || { note: 'No input parameters required' }, null, 2)}
                      </pre>

                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', margin: '10px 0 4px 0', fontWeight: 600 }}>
                        OUTPUT SCHEMA (Strict Ajv)
                      </div>
                      <pre className="schema-viewer-pre">
                        {JSON.stringify(service.output_schema || { note: 'Default JSON response payload' }, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
