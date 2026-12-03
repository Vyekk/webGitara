import { useEffect, useState } from 'react';
import { User } from 'types';
import useRequiredUser from './useRequiredUser';
import { UsersService } from 'services/UsersService';

type AccountRole = 'admin' | 'moderator' | 'user';

const useAdminUsers = () => {
    const currentUser = useRequiredUser();
    const [users, setUsers] = useState<User[]>([]);
    const [error, setError] = useState<string | null>(null);

    const usersService = new UsersService();

    useEffect(() => {
        const fetchUsers = async () => {
            if (!Array.isArray(currentUser.roles) || !currentUser.roles.includes('admin')) {
                setError('Brak dostępu');
                return;
            }

            try {
                const loadedUsers = await usersService.loadUsers();
                setUsers(loadedUsers);
            } catch (err) {
                setError('Błąd wczytywania użytkowników brak admina');
            }
        };

        fetchUsers();
    }, [currentUser]);

    const changeUserRole = async (targetUserId: string, newRole: AccountRole): Promise<boolean> => {
        if (!Array.isArray(currentUser.roles) || !currentUser.roles.includes('admin')) {
            setError('Brak uprawnień do zmiany roli.');
            return false;
        }

        try {
            await usersService.updateUserRole(targetUserId, newRole);
            setUsers((prev) =>
                prev.map((user) =>
                    user.idUser === targetUserId
                        ? {
                              ...user,
                              roles: [newRole],
                          }
                        : user,
                ),
            );
            return true;
        } catch (err) {
            setError('Nie udało się zmienić roli');
            return false;
        }
    };

    const deleteUser = async (targetUserId: string): Promise<boolean> => {
        if (!Array.isArray(currentUser.roles) || !currentUser.roles.includes('admin')) {
            setError('Brak uprawnień do usuwania kont.');
            return false;
        }

        try {
            await usersService.deleteUser(targetUserId);
            setUsers((prev) => prev.filter((u) => u.idUser !== targetUserId));
            return true;
        } catch (err) {
            setError('Nie udało się usunąć użytkownika');
            return false;
        }
    };

    const getUserById = async (idUser: string): Promise<User | null> => {
        return await usersService.getUserById(idUser);
    };

    return {
        users,
        error,
        changeUserRole,
        deleteUser,
        getUserById,
    };
};

export default useAdminUsers;
