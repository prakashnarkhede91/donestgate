# NestGate Admin Panel - Quick Reference

## Component Locations

```
/sessions/stoic-elegant-feynman/mnt/outputs/nestgate/apps/web/src/pages/
```

## Files Created

| Component | File | Purpose |
|-----------|------|---------|
| LoginPage | `auth/LoginPage.tsx` | Two-step OTP authentication |
| DashboardPage | `dashboard/DashboardPage.tsx` | Overview with stats, charts, recent activity |
| ResidentsPage | `residents/ResidentsPage.tsx` | Resident management with approval workflow |
| GuardsPage | `guards/GuardsPage.tsx` | Security personnel registration & shift management |
| VisitorsPage | `visitors/VisitorsPage.tsx` | Visitor entry logging & live tracking |
| NoticesPage | `notices/NoticesPage.tsx` | Society announcements & notice board |
| TicketsPage | `tickets/TicketsPage.tsx` | Helpdesk tickets & complaint management |
| SettingsPage | `settings/SettingsPage.tsx` | Society config, theme, notifications |
| index.ts | `index.ts` | Export barrel for all components |

## Key Features by Page

### LoginPage
- Two-step OTP (phone → 6-digit code)
- +91 country code prefix
- Auto-focus OTP digits
- 30-second resend countdown
- Beautiful gradient background with Home icon logo

### DashboardPage
- 4 stat cards (Residents, Guards, Visitors, Tickets)
- 7-day visitor traffic AreaChart
- Recent visitors list
- Quick action buttons
- Responsive grid layout (1/2/4 columns)

### ResidentsPage
- Search by name or flat
- Tab filters: All / Pending / Approved / Owners
- Approve action for pending residents
- Resident avatar with initials
- Status badges (Approved/Pending)

### GuardsPage
- Add Guard dialog with phone, name, gate, shift
- Guard list with shift-colored badges
- Gate assignment (Vehicle/Pedestrian/Service)
- Shift options: Morning/Afternoon/Night
- Active/Inactive status

### VisitorsPage
- 3 tabs: Live Entries / Full Log / Pre-Approvals
- Live entries with pulsing green indicator
- Approve/Deny actions for pending
- Auto-refresh toggle (30s interval)
- Pre-approved guest OTPs with validity
- Search and date filtering

### NoticesPage
- New Notice dialog (title, body, type, pin, expiry)
- Type filters: All / Emergency / Maintenance / General / Event
- Pinned notices highlighted with border
- Notice cards in 2-column grid
- Type-specific colors (Emergency=red, etc.)
- Delete button for each notice

### TicketsPage
- 3 stat cards: Open / In Progress / Resolved
- 5 status tabs for filtering
- Ticket table with ID, title, resident, priority, status
- Priority dots (HIGH=red, MEDIUM=yellow, LOW=green)
- Detail dialog with timeline and status update
- Click row to open details

### SettingsPage
- **General Tab:** Society name, address, city, state, contact info
- **Gates & Blocks Tab:** Add/list gates and residential blocks
- **Appearance Tab:** 2 theme options (Corporate Blue, Premium Purple)
  - Color mode: Light/Dark/System
  - Border radius: Small/Medium/Large
- **Notifications Tab:** Email/SMS/Push toggles

## Common Patterns

### Data Fetching with Fallback
```typescript
const [data, setData] = useState(null);
const [isLoading, setIsLoading] = useState(true);

useEffect(() => {
  const fetch = async () => {
    try {
      const result = await apiFunction();
      setData(result);
    } catch (error) {
      console.log('Using mock data:', error.message);
      setData(MOCK_DATA);
    } finally {
      setIsLoading(false);
    }
  };
  fetch();
}, []);
```

### Toast Notifications
```typescript
toast.success('Action completed');
toast.error('Failed to perform action');
```

### Loading Skeleton
```typescript
{isLoading ? (
  <Skeleton className="h-16" />
) : (
  // Component content
)}
```

### Status Color Helper
```typescript
const getStatusColor = (status: string) => {
  switch (status) {
    case 'ACTIVE':
      return 'bg-success/10 text-success border-success/20';
    case 'PENDING':
      return 'bg-warning/10 text-warning border-warning/20';
    default:
      return 'bg-muted text-muted-foreground';
  }
};
```

## Import Examples

### In Router Configuration
```typescript
import {
  LoginPage,
  DashboardPage,
  ResidentsPage,
  GuardsPage,
  VisitorsPage,
  NoticesPage,
  TicketsPage,
  SettingsPage,
} from '@/pages';
```

### Individual Imports
```typescript
import { LoginPage } from '@/pages/auth/LoginPage';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
```

## API Calls Used

### Auth
- `authApi.sendOtp(phone)`
- `authApi.verifyOtp({phone, otp, sessionId})`

### Society
- `societyApi.getStats()`
- `societyApi.get()`
- `societyApi.update(society)`
- `societyApi.addGate(gate)`
- `societyApi.addBlock(block)`

### Residents
- `residentsApi.list()`
- `residentsApi.approve(id)`

### Guards
- `guardsApi.list()`
- `guardsApi.register(guardData)`

### Visitors
- `visitorsApi.entryLog()`
- `visitorsApi.history()`
- `visitorsApi.approve(id)`
- `visitorsApi.deny(id)`

### Notices
- `noticesApi.list()`
- `noticesApi.create(notice)`
- `noticesApi.delete(id)`

### Tickets
- `ticketsApi.list()`
- `ticketsApi.updateStatus(id, status)`

## Styling Utilities

### Responsive Grids
```typescript
// 1 column on mobile, 2 on tablet, 4 on desktop
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
```

### Card Hover Effect
```typescript
<tr className="border-b hover:bg-muted/50 transition-colors">
```

### Badge Variant Classes
```typescript
// Success badge
className="bg-success/10 text-success border-success/20"

// Warning badge
className="bg-warning/10 text-warning border-warning/20"

// Error badge
className="bg-destructive/10 text-destructive border-destructive/20"
```

### Utility Functions from @/lib/utils
```typescript
import { 
  cn,              // Classname merger
  formatDate,      // Date formatting
  formatDateTime,  // DateTime formatting
  timeAgo,         // Relative time (e.g., "2 hours ago")
  getInitials,     // Extract initials from name
  statusColor,     // Color for status
  capitalize       // Capitalize string
} from '@/lib/utils';
```

## Mock Data Examples

### Resident
```typescript
{
  id: '1',
  user: { name: 'Swapnil Patil', phone: '+919876543210' },
  flat: { flatNumber: '101', block: { name: 'A' } },
  isOwner: true,
  isApproved: true,
  createdAt: '2024-01-15'
}
```

### Guard
```typescript
{
  id: '1',
  user: { name: 'Guard Singh', phone: '+919000000001' },
  gate: { name: 'Main Gate' },
  shift: 'MORNING',
  isActive: true,
  joinedAt: '2024-01-10'
}
```

### Visitor
```typescript
{
  id: '1',
  name: 'Rajesh Kumar',
  purpose: 'Delivery',
  flat: { flatNumber: '101', block: { name: 'A' } },
  gate: { name: 'Main Gate' },
  status: 'PENDING',
  checkInTime: '2024-02-22T10:30:00Z'
}
```

### Notice
```typescript
{
  id: '1',
  title: 'Water Supply Maintenance',
  body: 'Water supply will be interrupted...',
  type: 'MAINTENANCE',
  isPinned: true,
  createdAt: '2024-02-20',
  expiresAt: null
}
```

### Ticket
```typescript
{
  id: '001',
  title: 'Water leakage in kitchen',
  description: 'Water is leaking from ceiling...',
  category: 'Plumbing',
  resident: { name: 'Raj Kumar', flat: 'A-101' },
  priority: 'HIGH',
  status: 'OPEN',
  createdAt: '2024-02-22'
}
```

## UI Components Used

All from `@/components/ui/`:
- Button
- Badge
- Card
- Input
- Label
- Avatar
- Separator
- Skeleton
- Dialog
- Select
- Tabs

## Icons Used (Lucide React)

- Home, Users, Shield, UserCheck, MessageSquare (StatsCard icons)
- Gift, Check, X, RefreshCw (Visitor icons)
- Plus, Pin, Trash2, Megaphone (Notice icons)
- AlertCircle, Dot (Ticket icons)
- Palette, Bell, Building2, Zap (Settings icons)
- MoreVertical (Menu icons)

## Zustand Store

### Auth Store (`@/store/auth.store`)
```typescript
const { user, accessToken, refreshToken } = useAuthStore();

// After login:
useAuthStore.setState({
  user: response.user,
  accessToken: response.accessToken,
  refreshToken: response.refreshToken,
});
```

## Environment & Routing

### Suggested Route Setup
```typescript
const routes = [
  { path: '/login', element: <LoginPage /> },
  { path: '/dashboard', element: <DashboardPage /> },
  { path: '/residents', element: <ResidentsPage /> },
  { path: '/guards', element: <GuardsPage /> },
  { path: '/visitors', element: <VisitorsPage /> },
  { path: '/notices', element: <NoticesPage /> },
  { path: '/tickets', element: <TicketsPage /> },
  { path: '/settings', element: <SettingsPage /> },
];
```

### Redirect on Login
```typescript
// In LoginPage
const { user } = useAuthStore();
useEffect(() => {
  if (user) navigate('/dashboard');
}, [user, navigate]);
```

## LocalStorage

- Society data can be stored: `localStorage.getItem('society')`
- Parsed as JSON: `JSON.parse(societyData)`

## Production Checklist

- [x] All TypeScript types defined
- [x] Error handling with try/catch
- [x] Mock data fallbacks
- [x] Loading states with Skeleton
- [x] Toast notifications for feedback
- [x] Form validation
- [x] Responsive design
- [x] Accessibility features
- [x] Dialog/Modal components
- [x] Real-time features (auto-refresh)
- [x] Theme customization
- [x] Date/time formatting
- [x] Status/type color coding
- [x] Avatar with initials
- [x] Badge variants

## Next Steps

1. Copy all files to your `src/pages/` directory
2. Set up API handlers in `@/lib/api`
3. Configure auth store in `@/store/auth.store`
4. Add routes to your router configuration
5. Ensure UI components are available in `@/components/ui`
6. Test each page with mock data
7. Connect to real API when ready

---

For detailed documentation, see PAGES_DOCUMENTATION.md
