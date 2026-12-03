import { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import useRequiredUser from 'utils/useRequiredUser';

// Strona tylko dla wybranych ról (sprawdza też backend; tu chodzi o to, żeby nie pokazywać pustej strony).
const RequireRole = ({ roles, children }: { roles: string[]; children: ReactNode }) => {
    const user = useRequiredUser();
    const allowed = Array.isArray(user.roles) && user.roles.some((r) => roles.includes(r));
    return allowed ? <>{children}</> : <Navigate to="/play/dashboard" replace />;
};

export default RequireRole;
