'use client';

import { useCallback } from 'react';

export default function Home() {
  const enhancePlanner = useCallback((event) => {
    const frame = event.currentTarget;
    const doc = frame.contentDocument;
    if (!doc || doc.getElementById('gio-approved-css')) return;

    const css = doc.createElement('link');
    css.id = 'gio-approved-css';
    css.rel = 'stylesheet';
    css.href = '/gio-mobile-approved.css?v=032';
    doc.head.appendChild(css);

    const script = doc.createElement('script');
    script.id = 'gio-approved-js';
    script.src = '/gio-mobile-approved.js?v=032';
    script.defer = true;
    doc.body.appendChild(script);

    const trips = doc.createElement('script');
    trips.id = 'gio-trips-js';
    trips.src = '/gio-trips-pro.js?v=032';
    trips.defer = true;
    doc.body.appendChild(trips);

    const personnel = doc.createElement('script');
    personnel.id = 'gio-personnel-js';
    personnel.src = '/gio-personnel-pro.js?v=032';
    personnel.defer = true;
    doc.body.appendChild(personnel);

    const menu = doc.createElement('script');
    menu.id='gio-smart-menu-js';
    menu.src='/gio-smart-menu.js?v=032';
    menu.defer=true;
    doc.body.appendChild(menu);

    const master=document.createElement('script');
    master.id='gio-master-dashboard-js';
    master.src='/gio-master-dashboard.js?v=032';
    master.defer=true;
    doc.body.appendChild(master);

    const dossier=document.createElement('script');
    dossier.id='gio-project-dossier-js';
    dossier.src='/gio-project-dossier.js?v=032';
    dossier.defer=true;
    doc.body.appendChild(dossier);

    const scanner=document.createElement('script');
    scanner.id='gio-receipt-scanner-js';
    scanner.src='/gio-receipt-scanner.js?v=032';
    scanner.defer=true;
    doc.body.appendChild(scanner);

    const workbook = doc.createElement('script');
    workbook.id = 'gio-workbook-pro-js';
    workbook.src = '/gio-workbook-pro.js?v=032';
    workbook.defer = true;
    doc.body.appendChild(workbook);

    const clients = doc.createElement('script');
    clients.id = 'gio-clients-pro-js';
    clients.src = '/gio-clients-pro.js?v=033';
    clients.defer = true;
    doc.body.appendChild(clients);

    const vehicles = doc.createElement('script');
    vehicles.id = 'gio-vehicles-pro-js';
    vehicles.src = '/gio-vehicles-pro.js?v=032';
    vehicles.defer = true;
    doc.body.appendChild(vehicles);

    const tools = doc.createElement('script');
    tools.id = 'gio-tools-pro-js';
    tools.src = '/gio-tools-pro.js?v=032';
    tools.defer = true;
    doc.body.appendChild(tools);

    const offers = doc.createElement('script');
    offers.id = 'gio-offers-pro-js';
    offers.src = '/gio-offers-pro.js?v=039';
    offers.defer = true;
    doc.body.appendChild(offers);

    const invoices = doc.createElement('script');
    invoices.id = 'gio-invoices-pro-js';
    invoices.src = '/gio-invoices-pro.js?v=039';
    invoices.defer = true;
    doc.body.appendChild(invoices);

    const dashboardPro = doc.createElement('script');
    dashboardPro.id = 'gio-dashboard-pro-js';
    dashboardPro.src = '/gio-dashboard-pro.js?v=033';
    dashboardPro.defer = true;
    doc.body.appendChild(dashboardPro);

    const guard = doc.createElement('script');
    guard.id = 'gio-data-guard-js';
    guard.src = '/gio-data-guard.js?v=035';
    guard.defer = true;
    doc.body.appendChild(guard);

    const stock = doc.createElement('script');
    stock.id='gio-stock-pro-js';
    stock.src='/gio-stock-pro.js?v=032';
    stock.defer=true;
    doc.body.appendChild(stock);

    const expenses=document.createElement('script');
    expenses.id='gio-expenses-pro-js';
    expenses.src='/gio-expenses-pro.js?v=032';
    expenses.defer=true;
    doc.body.appendChild(expenses);

    const planningPro=document.createElement('script');
    planningPro.id='gio-planning-pro-js';
    planningPro.src='/gio-planning-pro.js?v=032';
    planningPro.defer=true;
    doc.body.appendChild(planningPro);

    const hoursPro=document.createElement('script');
    hoursPro.id='gio-hours-pro-js';
    hoursPro.src='/gio-hours-pro.js?v=032';
    hoursPro.defer=true;
    doc.body.appendChild(hoursPro);

    const materialsPro=document.createElement('script');
    materialsPro.id='gio-materials-pro-js';
    materialsPro.src='/gio-materials-pro.js?v=032';
    materialsPro.defer=true;
    doc.body.appendChild(materialsPro);

    const projectArchive=document.createElement('script');
    projectArchive.id='gio-project-archive-js';
    projectArchive.src='/gio-project-archive.js?v=032';
    projectArchive.defer=true;
    doc.body.appendChild(projectArchive);

    const analyticsPro=document.createElement('script');
    analyticsPro.id='gio-analytics-pro-js';
    analyticsPro.src='/gio-analytics-pro.js?v=032';
    analyticsPro.defer=true;
    doc.body.appendChild(analyticsPro);

    const remindersPro = doc.createElement('script');
    remindersPro.id = 'gio-reminders-pro-js';
    remindersPro.src = '/gio-reminders-pro.js?v=032';
    remindersPro.defer = true;
    doc.body.appendChild(remindersPro);

    const worklinkMaster=document.createElement('script');
    worklinkMaster.src='/gio-worklink-master-pro.js?v=032';
    worklinkMaster.defer=true;
    doc.body.appendChild(worklinkMaster);

    const liveReady=document.createElement('script');
    liveReady.id='gio-live-readiness-pro-js';
    liveReady.src='/gio-live-readiness-pro.js?v=041';
    liveReady.defer=true;
    doc.body.appendChild(liveReady);

    const paymentsPro=document.createElement('script');
    paymentsPro.id='gio-payments-pro-js';
    paymentsPro.src='/gio-payments-pro.js?v=032';
    paymentsPro.defer=true;
    doc.body.appendChild(paymentsPro);

    const brandingPro=document.createElement('script');
    brandingPro.id='gio-branding-studio-pro-js';
    brandingPro.src='/gio-branding-studio-pro.js?v=032';
    brandingPro.defer=true;
    doc.body.appendChild(brandingPro);

    const todoAppointmentsPro=document.createElement('script');
    todoAppointmentsPro.id='gio-todo-appointments-pro-js';
    todoAppointmentsPro.src='/gio-todo-appointments-pro.js?v=032';
    todoAppointmentsPro.defer=true;
    doc.body.appendChild(todoAppointmentsPro);

    const todoFix=document.createElement('script');
    todoFix.id='gio-todo-visible-fix-js';
    todoFix.src='/gio-todo-visible-fix.js?v=035';
    todoFix.defer=true;
    doc.body.appendChild(todoFix);

    const cloudPro=document.createElement('script');
    cloudPro.id='gio-cloud-sync-pro-js';
    cloudPro.src='/gio-cloud-sync-pro.js?v=043';
    cloudPro.defer=true;
    doc.body.appendChild(cloudPro);

    // Standalone planner loads its approved agenda before first display.
    // Also cover a cached older planner document, without waiting five seconds.
    if (!doc.getElementById('gio-agenda-vertical-pro-css')) {
      const css = doc.createElement('link');
      css.id = 'gio-agenda-vertical-pro-css';
      css.rel = 'stylesheet';
      css.href = '/gio-agenda-vertical-pro.css?v=004';
      doc.head.appendChild(css);
    }
    if (!doc.getElementById('gio-agenda-vertical-pro-js') || typeof frame.contentWindow?.gioApprovedAgendaRender !== 'function') {
      const agenda = doc.createElement('script');
      agenda.id = 'gio-agenda-vertical-pro-js';
      doc.getElementById(agenda.id)?.remove();
      agenda.src = '/gio-agenda-vertical-pro.js?v=004';
      agenda.onerror = () => { const box = doc.getElementById('gioDashboardAgenda'); if (box) box.textContent = 'Agenda kon niet worden geladen. Vernieuw de pagina.'; };
      doc.body.appendChild(agenda);
    }

    window.setTimeout(() => {
      if (doc.getElementById('gio-gmartina-documents-pro-js')) return;
      const gm = doc.createElement('script');
      gm.id = 'gio-gmartina-documents-pro-js';
      gm.src = '/gio-gmartina-documents-pro.js?v=006';
      doc.body.appendChild(gm);
    }, 5600);

    // AI Offerte Assistent PRO - testmodule
    window.setTimeout(() => {
      if (doc.getElementById('gio-ai-offerte-assistent-js')) return;
      const aiOffer = doc.createElement('script');
      aiOffer.id = 'gio-ai-offerte-assistent-js';
      aiOffer.src = '/gio-ai-offerte-assistent.js?v=002';
      doc.body.appendChild(aiOffer);
    }, 6100);

    // Google Maps Routes voor KM Registratie PRO
    window.setTimeout(() => {
      if (doc.getElementById('gio-km-routes-pro-js')) return;
      const kmRoutes = doc.createElement('script');
      kmRoutes.id = 'gio-km-routes-pro-js';
      kmRoutes.src = '/gio-km-routes-pro.js?v=003';
      doc.body.appendChild(kmRoutes);
    }, 6600);

    // Laatste stabiliteitslaag: facturen/betalingen + integriteitscontrole
    window.setTimeout(() => {
      if (doc.getElementById('gio-stability-live-ready-004-js')) return;
      const stability = doc.createElement('script');
      stability.id = 'gio-stability-live-ready-004-js';
      stability.src = '/gio-stability-live-ready-004.js?v=004';
      doc.body.appendChild(stability);
    }, 7100);

    // Definitieve automatische Live Ready controle
    window.setTimeout(() => {
      if (doc.getElementById('gio-final-live-test-005-js')) return;
      const finalTest = doc.createElement('script');
      finalTest.id = 'gio-final-live-test-005-js';
      finalTest.src = '/gio-final-live-test-005.js?v=007';
      doc.body.appendChild(finalTest);
    }, 7600);

    // Veilige compatibiliteitsimport voor bestaande/live MASTER-backups
    window.setTimeout(() => {
      if (doc.getElementById('gio-safe-master-import-007-js')) return;
      const safeImport = doc.createElement('script');
      safeImport.id = 'gio-safe-master-import-007-js';
      safeImport.src = '/gio-safe-master-import-007.js?v=011';
      doc.body.appendChild(safeImport);
    }, 8100);

    // Definitieve reparatie Stabiliteit & Back-up PRO
    window.setTimeout(() => {
      if (doc.getElementById('gio-backup-fix-008-js')) return;
      const backupFix = doc.createElement('script');
      backupFix.id = 'gio-backup-fix-008-js';
      backupFix.src = '/gio-backup-fix-008.js?v=012';
      doc.body.appendChild(backupFix);
    }, 8600);
  }, []);

  return (
    <iframe
      src="/planner.html"
      title="GIO Business Planner PRO"
      onLoad={enhancePlanner}
      style={{ width: '100%', height: '100vh', border: 0, display: 'block' }}
    />
  );
}

