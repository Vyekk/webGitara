import { useState } from 'react';
import styles from './UsersList.module.scss';
import { User } from 'types';
interface UsersListProps {
    users: User[];
    searchingTerm?: string;
    setSelectedUser: React.Dispatch<React.SetStateAction<User | null>>;
}

const UsersList = ({ users, searchingTerm = '', setSelectedUser }: UsersListProps) => {
    const [activeUser, setActiveUser] = useState<User | null>(null);
    const filteredUsers = users.filter((u) => u.username.toLowerCase().includes(searchingTerm.toLowerCase()));

    const handleUserClick = (user: User) => {
        setActiveUser(user);
        setSelectedUser(user);
    };

    return (
        <div className={styles.listOfUsers}>
            <ul>
                {filteredUsers.map((u) => (
                    <li key={u.idUser}>
                        <button
                            type="button"
                            className={activeUser?.idUser === u.idUser ? styles.active : styles.item}
                            aria-pressed={activeUser?.idUser === u.idUser}
                            onClick={() => handleUserClick(u)}
                        >
                            <span className={styles.avatar} aria-hidden="true">
                                {u.username.slice(0, 1).toUpperCase()}
                            </span>
                            {u.username}
                        </button>
                    </li>
                ))}
            </ul>
            {filteredUsers.length === 0 && <p className={styles.empty}>Nikogo nie znaleziono.</p>}
        </div>
    );
};

export default UsersList;
