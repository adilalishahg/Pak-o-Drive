'use client';

import React from 'react';
import { ThemeIcon } from '../common/ThemeIcon';
import { useSiteTheme } from '../common/DynamicThemeProvider';

const STATS = [
  { value: 'COD', label: 'Payment on Delivery', icon: 'shield' },
  { value: 'RWP / ISB', label: 'Free Local Delivery', icon: 'shipping' },
  { value: 'Pakistan', label: 'Nationwide Delivery', icon: 'box' },
  { value: 'Chat', label: 'WhatsApp Support', icon: 'headset' },
];

export function HomeStatsSection() {
  const { theme } = useSiteTheme();
  const isModernGreen = theme.layoutTheme === 'modern-green';
  const isCleanWhite = theme.layoutTheme === 'theme1';
  return (
    <section aria-label="Store services" className={`py-5 ${isModernGreen ? 'stats-section-green' : isCleanWhite ? 'bg-slate-50 border-y border-slate-200/60' : 'bg-light border-top border-bottom'}`}>
      <div className="container-fluid px-3 px-lg-5">
        <div className="row g-3">
          {STATS.map(({value,label,icon}) => (
            <div key={label} className="col-6 col-md-3 text-center py-4">
              <div className={isModernGreen || isCleanWhite ? 'usp-circle mb-3' : ''}>
                <ThemeIcon name={icon} className="fa-2x mb-2 d-block" style={{color: isModernGreen ? '#d4af37' : 'var(--pd-primary)'}} />
                <span className="fw-bold d-block" style={{fontSize:'1.1rem', color: isModernGreen || isCleanWhite ? '#0d231d' : '#1e293b'}}>{value}</span>
              </div>
              <span style={{fontSize:'0.85rem', color:isModernGreen ? '#eae7db' : '#475569', fontWeight:600}}>{label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
