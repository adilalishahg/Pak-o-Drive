'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { AdminUploadProvider } from '../../context/AdminUploadContext';
import { AdminErrorProvider } from '../../context/AdminErrorContext';
import { AdminGlobalErrorBar } from '../../components/admin/common/AdminGlobalErrorBar';
import { AdminAiDrawer } from '../../components/admin/ai-copilot/AdminAiDrawer';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [authorized, setAuthorized] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth <= 768) {
        setSidebarOpen(false);
      } else {
        setSidebarOpen(true);
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (pathname === '/admin/login') {
      setAuthorized(true);
      return;
    }
    let active = true;
    fetch('/api/admin/auth', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data?.authenticated) {
          setAuthorized(true);
        } else {
          setAuthorized(false);
          router.push('/admin/login');
        }
      })
      .catch(() => {
        if (!active) return;
        setAuthorized(false);
        router.push('/admin/login');
      });
    return () => {
      active = false;
    };
  }, [router, pathname]);

  const handleLogout = async () => {
    await fetch('/api/admin/auth', { method: 'DELETE' }).catch(() => {});
    router.push('/admin/login');
    router.refresh();
  };

  if (pathname === '/admin/login') {
    return <>{children}</>;
  }

  const menuItems = [
    { name: 'Dashboard', path: '/admin', icon: 'fas fa-chart-line' },
    { name: 'AI Copilot & Brain', path: '/admin/ai-copilot', icon: 'fas fa-brain' },
    { name: 'Products', path: '/admin/products', icon: 'fas fa-box' },
    { name: 'Product Ads & Sales', path: '/admin/products/ads-analytics', icon: 'fas fa-bullhorn' },
    { name: 'Categories', path: '/admin/categories', icon: 'fas fa-tags' },
    { name: 'SEO Center', path: '/admin/seo', icon: 'fas fa-search-dollar' },
    { name: 'Auto Blogs & SEO', path: '/admin/blogs', icon: 'fas fa-newspaper' },
    { name: 'Orders & Sales', path: '/admin/orders', icon: 'fas fa-shopping-cart' },
    { name: 'Promotions', path: '/admin/promotions', icon: 'fas fa-percentage' },
    { name: 'Inbox Messages', path: '/admin/contacts', icon: 'fas fa-envelope' },
    { name: 'Newsletter Subscribers', path: '/admin/subscribers', icon: 'fas fa-users' },
    { name: 'Analytics Deep-Dive', path: '/admin/analytics', icon: 'fas fa-chart-bar' },
    { name: 'WhatsApp Auto-Bot', path: '/admin/whatsapp-bot', icon: 'fab fa-whatsapp' },
    { name: 'Viral Ad & Trends Lab', path: '/admin/trending-intelligence', icon: 'fas fa-fire' },
    { name: 'Theme & Appearance', path: '/admin/theme', icon: 'fas fa-palette' },
    { name: 'Site Info & Policies', path: '/admin/site-info', icon: 'fas fa-info-circle' },
  ];


  return (
    <AdminErrorProvider>
      <AdminUploadProvider>
        <div
          className="d-flex min-vh-100"
        style={{
          background: '#f8fafc',
          fontFamily: "'Inter', sans-serif",
        }}
      >
        <style dangerouslySetInnerHTML={{ __html: `
          @media (max-width: 768px) {
            .admin-sidebar {
              position: fixed !important;
              top: 0 !important;
              left: 0 !important;
              width: 100% !important;
              height: 100vh !important;
              height: 100dvh !important;
              z-index: 2000 !important;
              transform: ${sidebarOpen ? 'translateY(0)' : 'translateY(-100%)'} !important;
              opacity: ${sidebarOpen ? '1' : '0'} !important;
              visibility: ${sidebarOpen ? 'visible' : 'hidden'} !important;
              transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1) !important;
              max-width: 100% !important;
            }
            .admin-sidebar-nav-container {
              display: flex !important;
              flex-direction: column !important;
              justify-content: flex-start !important;
              align-items: center !important;
              overflow-y: auto !important;
            }
            .admin-sidebar-nav {
              align-items: center !important;
              justify-content: flex-start !important;
              text-align: center !important;
              width: 100% !important;
              gap: 1.25rem !important;
              padding-top: 1rem !important;
              padding-bottom: 1rem !important;
            }
            .admin-sidebar-link {
              justify-content: center !important;
              width: 100% !important;
              font-size: 1.15rem !important;
              padding: 12px 20px !important;
            }
            .admin-header-title {
              font-size: 1.1rem !important;
              max-width: 240px !important;
              white-space: nowrap !important;
              overflow: hidden !important;
              text-overflow: ellipsis !important;
            }
          }
          @keyframes fadeInDown {
            from { opacity: 0; transform: translateY(-12px); }
            to { opacity: 1; transform: translateY(0); }
          }
          @keyframes fadeInUp {
            from { opacity: 0; transform: translateY(12px); }
            to { opacity: 1; transform: translateY(0); }
          }
          @keyframes slideInRight {
            from { transform: translateX(100%); }
            to { transform: translateX(0); }
          }
        `}} />

        {/* Sidebar */}
        <div
          style={{
            width: sidebarOpen ? '260px' : '0px',
            overflow: 'hidden',
            background: '#0f172a',
            color: '#e2e8f0',
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            boxShadow: '4px 0 20px rgba(0,0,0,0.08)',
            zIndex: 1000,
            position: 'sticky',
            top: 0,
            height: '100vh',
          }}
          className="d-flex flex-column admin-sidebar"
        >
          {/* Brand */}
          <div className="p-4 border-bottom border-secondary d-flex align-items-center justify-content-between">
            <Link href="/admin" className="text-decoration-none d-flex align-items-center gap-2">
              <div
                className="d-flex align-items-center justify-content-center rounded"
                style={{
                  width: '36px',
                  height: '36px',
                  background: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                }}
              >
                <i className="fas fa-shopping-bag text-white" />
              </div>
              <span className="fw-bold text-white fs-5" style={{ letterSpacing: '-0.5px' }}>
                PAKODRIVE
              </span>
            </Link>
            <span className="badge bg-secondary px-2 py-1 text-xs uppercase d-none d-md-inline-block" style={{ fontSize: '0.65rem' }}>
              Admin
            </span>
            <button
              onClick={() => setSidebarOpen(false)}
              className="btn btn-link text-white p-0 d-md-none border-0"
              style={{ textDecoration: 'none' }}
              aria-label="Close sidebar"
            >
              <i className="fas fa-times fs-4" />
            </button>
          </div>

          {/* Navigation links */}
          <div className="flex-grow-1 p-3 overflow-y-auto admin-sidebar-nav-container">
            <ul className="nav flex-column gap-2 admin-sidebar-nav">
              {menuItems.map((item) => {
                const isActive =
                  pathname === item.path ||
                  (item.path === '/admin/products/ads-analytics' && pathname?.startsWith('/admin/products/ads-analytics')) ||
                  (item.path === '/admin/products' && pathname?.startsWith('/admin/products') && !pathname?.startsWith('/admin/products/ads-analytics'));
                return (
                  <li key={item.path} className="nav-item">
                    <Link
                      href={item.path}
                      prefetch={false}
                      onClick={() => {
                        if (window.innerWidth <= 768) {
                          setSidebarOpen(false);
                        }
                      }}
                      className="nav-link d-flex align-items-center gap-3 px-3 py-2.5 rounded-3 text-decoration-none transition-all admin-sidebar-link"
                      style={{
                        color: isActive ? '#ffffff' : '#94a3b8',
                        background: isActive ? 'linear-gradient(to right, #ea580c, #f97316)' : 'transparent',
                        fontWeight: isActive ? 600 : 500,
                        boxShadow: isActive ? '0 4px 12px rgba(249, 115, 22, 0.2)' : 'none',
                      }}
                    >
                      <i className={`${item.icon} fs-5`} style={{ width: '20px' }} />
                      <span>{item.name}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Footer info & logout */}
          <div className="p-3 border-top border-secondary bg-black bg-opacity-25">
            <button
              onClick={handleLogout}
              className="btn btn-outline-danger w-100 d-flex align-items-center justify-content-center gap-2 border-0"
              style={{ fontWeight: 500 }}
            >
              <i className="fas fa-sign-out-alt" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* Main Workspace Area */}
        <div className="flex-grow-1 d-flex flex-column min-w-0 overflow-x-hidden" style={{ height: '100vh', overflowY: 'auto' }}>
          {/* Top Navbar Header */}
          <header
            className="bg-white border-bottom px-3 px-md-4 py-2 py-md-3 d-flex align-items-center justify-content-between sticky-top flex-wrap gap-2"
            style={{ minHeight: '64px', zIndex: 99 }}
          >
            <div className="d-flex align-items-center gap-2 gap-sm-3 min-w-0">
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="btn btn-light rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '38px', height: '38px' }}
                aria-label="Toggle sidebar"
              >
                <i className="fas fa-bars text-dark" />
              </button>
              <h4 className="fw-bold mb-0 text-secondary admin-header-title text-truncate" style={{ letterSpacing: '-0.3px', fontSize: '1.1rem' }}>
                {menuItems.find((item) => item.path === pathname)?.name || 'Admin Panel'}
              </h4>
            </div>

            <div className="d-flex align-items-center gap-2 gap-sm-3 flex-shrink-0">
              <Link
                href="/"
                target="_blank"
                className="btn btn-outline-secondary btn-sm rounded-pill px-2.5 px-sm-3 d-flex align-items-center gap-1.5"
                style={{ fontWeight: 500, fontSize: '0.8rem' }}
              >
                <i className="fas fa-external-link-alt" />
                <span className="d-none d-sm-inline">View Storefront</span>
              </Link>
              <div className="vr text-muted my-2 d-none d-sm-block" />
              <div className="d-flex align-items-center gap-2">
                <div
                  className="rounded-circle bg-secondary d-flex align-items-center justify-content-center text-white fw-bold flex-shrink-0"
                  style={{ width: '34px', height: '34px', fontSize: '0.85rem' }}
                >
                  AD
                </div>
                <div className="d-none d-md-block text-start">
                  <p className="mb-0 fw-bold text-dark lh-1" style={{ fontSize: '0.85rem' }}>
                    Adil Admin
                  </p>
                  <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                    Superuser
                  </span>
                </div>
              </div>
            </div>
          </header>

          {/* Content Body */}
          <main className="p-2 p-sm-3 p-md-4 pb-28 sm:pb-16 flex-grow-1 w-100 min-w-0 overflow-x-hidden" style={{ maxWidth: '1600px', margin: '0 auto' }}>
            <AdminGlobalErrorBar />
            {authorized ? children : (
              <div className="d-flex align-items-center justify-content-center" style={{ minHeight: '300px' }}>
                <div className="spinner-border text-primary" role="status">
                  <span className="visually-hidden">Loading...</span>
                </div>
              </div>
            )}
          </main>
          {authorized && <AdminAiDrawer />}
        </div>
      </div>
    </AdminUploadProvider>
  </AdminErrorProvider>
  );
}
