import { MaintenancePageSkeleton } from '../../components/navigation/maintenanceLoading';

export function CorrectivePageSkeleton({
  view = 'general',
  isAdmin = false,
  announce = true,
}: {
  view?: string;
  isAdmin?: boolean;
  announce?: boolean;
}) {
  return (
    <MaintenancePageSkeleton kind="corrective" view={view} isAdmin={isAdmin} announce={announce} />
  );
}
