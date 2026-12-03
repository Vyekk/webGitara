import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import API_URL from 'config';

// Strona z linku w mailu aktywacyjnym: wysyła token do API i przenosi na logowanie z informacją o wyniku.
const ActivateAccount = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    useEffect(() => {
        const token = searchParams.get('token');
        if (!token) {
            navigate('/login?activation=error', { replace: true });
            return;
        }
        axios
            .post(`${API_URL}/api/users/activation`, { token })
            .then(() => navigate('/login?activation=ok', { replace: true }))
            .catch(() => navigate('/login?activation=error', { replace: true }));
    }, [searchParams, navigate]);

    return null;
};

export default ActivateAccount;
