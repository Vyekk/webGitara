// Pusta wartość REACT_APP_API_URL oznacza, że API jest pod tym samym adresem co frontend (np. obraz Dockera produkcyjnego).
const API_URL = import.meta.env.REACT_APP_API_URL ?? 'http://localhost:5000';
export default API_URL;
