// Shared mock data used across all screens for realistic UI preview.

export type DocItem = {
  id: string;
  title: string;
  category: string;
  date: string;
  size: string;
  source: 'mail' | 'cloud' | 'phone' | 'scan';
};

export const MOCK_DOCS: DocItem[] = [
  { id: '1',  title: 'T4 Statement 2023',           category: 'Tax',        date: 'Feb 28, 2024', size: '1.2 MB', source: 'mail'  },
  { id: '2',  title: 'Chase Bank — Jan Statement',  category: 'Banking',    date: 'Jan 31, 2024', size: '840 KB', source: 'mail'  },
  { id: '3',  title: 'Lease Agreement',             category: 'Legal',      date: 'Jan 15, 2024', size: '2.3 MB', source: 'cloud' },
  { id: '4',  title: 'Notice of Assessment 2022',   category: 'Tax',        date: 'Apr 15, 2024', size: '845 KB', source: 'mail'  },
  { id: '5',  title: 'Blue Cross Insurance Card',   category: 'Medical',    date: 'Jan 10, 2024', size: '320 KB', source: 'scan'  },
  { id: '6',  title: 'Offer Letter — Acme Inc',     category: 'Employment', date: 'Dec 20, 2023', size: '512 KB', source: 'mail'  },
  { id: '7',  title: 'Passport Scan',               category: 'Government', date: 'Nov  5, 2023', size: '1.8 MB', source: 'scan'  },
  { id: '8',  title: 'Hydro-Québec Invoice Jan',    category: 'Receipts',   date: 'Jan 18, 2024', size: '280 KB', source: 'mail'  },
  { id: '9',  title: 'RRSP Contribution 2023',      category: 'Tax',        date: 'Mar  1, 2024', size: '560 KB', source: 'mail'  },
  { id: '10', title: 'Lease Renewal Draft',         category: 'Legal',      date: 'Feb  5, 2024', size: '1.1 MB', source: 'cloud' },
  { id: '11', title: 'Lab Results — Dec 2023',      category: 'Medical',    date: 'Dec 18, 2023', size: '420 KB', source: 'mail'  },
  { id: '12', title: 'Rogers Invoice — Feb',        category: 'Receipts',   date: 'Feb 12, 2024', size: '210 KB', source: 'mail'  },
  { id: '13', title: 'Property Tax Receipt',        category: 'Tax',        date: 'Jan 12, 2024', size: '2.1 MB', source: 'mail'  },
  { id: '14', title: 'TD Visa Statement — Feb',     category: 'Banking',    date: 'Feb 15, 2024', size: '765 KB', source: 'mail'  },
  { id: '15', title: 'Vehicle Registration 2024',   category: 'Government', date: 'Mar 22, 2024', size: '940 KB', source: 'scan'  },
];

export const MOCK_NOTIFICATIONS = [
  {
    id: '1',
    type: 'success',
    title: 'Document categorized',
    description: 'T4 Statement 2023 has been categorized as Tax',
    time: '2m ago',
    unread: true,
  },
  {
    id: '2',
    type: 'processing',
    title: 'Processing document',
    description: 'Invoice_Q4_2023.pdf is being analyzed by AI',
    time: '5m ago',
    unread: true,
  },
  {
    id: '3',
    type: 'sync',
    title: 'Gmail sync complete',
    description: '3 new documents imported from Gmail',
    time: '15m ago',
    unread: false,
  },
  {
    id: '4',
    type: 'error',
    title: 'Upload failed',
    description: 'Contract_Draft.pdf exceeded 25 MB file limit',
    time: '1h ago',
    unread: true,
  },
  {
    id: '5',
    type: 'success',
    title: 'Batch analysis complete',
    description: '12 documents have been categorized successfully',
    time: '3h ago',
    unread: false,
  },
  {
    id: '6',
    type: 'insight',
    title: 'New insight available',
    description: 'You spent $2,400 more on utilities this quarter',
    time: '5h ago',
    unread: false,
  },
  {
    id: '7',
    type: 'sync',
    title: 'Dropbox sync started',
    description: 'Syncing 8 new files from Dropbox/Documents',
    time: '6h ago',
    unread: false,
  },
  {
    id: '8',
    type: 'success',
    title: 'Document ready',
    description: 'Passport Scan has been processed and is ready to view',
    time: 'Yesterday',
    unread: false,
  },
];
