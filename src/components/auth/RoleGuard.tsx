import { useEffect, type ReactNode } from 'react';
import { useAuthRbac, type RbacRole } from '../../context/AuthRbacContext';
import type { Language } from '../../types';

interface RoleGuardProps {
  allowedRoles: RbacRole[];
  lang: Language;
  allowInDevBypass?: boolean;
  requireDeveloperOwner?: boolean;
  onRedirectHome?: () => void;
  children: ReactNode;
}

/**
 * Strictly enforces active-role access control on protected dashboard routes.
 * Redirects immediately to the active role's authorized dashboard without rendering unauthorized UI.
 */
export function RoleGuard({
  allowedRoles,
  onRedirectHome,
  children,
}: RoleGuardProps) {
  const { activeRole } = useAuthRbac();
  const isAuthorized = allowedRoles.includes(activeRole);

  useEffect(() => {
    if (!isAuthorized) {
      onRedirectHome?.();
    }
  }, [isAuthorized, onRedirectHome]);

  if (!isAuthorized) {
    return null;
  }

  return <>{children}</>;
}
