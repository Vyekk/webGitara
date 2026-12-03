import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { UsersService } from 'services/UsersService';

// Strona z linku w mailu potwierdzającym nowy adres e-mail.
const ConfirmEmail = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    useEffect(() => {
        const token = searchParams.get('token');
        if (!token) {
            navigate('/login?email=error', { replace: true });
            return;
        }
        new UsersService()
            .confirmEmailChange(token)
            .then(() => navigate('/login?email=ok', { replace: true }))
            .catch(() => navigate('/login?email=error', { replace: true }));
    }, [searchParams, navigate]);

    return null;
};

export default ConfirmEmail;
