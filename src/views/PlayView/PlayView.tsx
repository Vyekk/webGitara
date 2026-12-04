import { useEffect, useContext, useRef, useState } from 'react';
import styles from 'views/PlayView/PlayView.module.scss';
import { Route, Routes, Navigate } from 'react-router-dom';
import DashboardView from 'views/DashboardView/DashboardView';
import { GuitarView } from 'views/GuitarView/GuitarView';
import { TablatureEditorView } from 'views/TablatureEditorView/TablatureEditorView';
import Modal from 'components/Modal/Modal';
import { ModalContext } from 'components/Modal/ModalContext';
import AppHeader from 'components/AppHeader/AppHeader';
import SongsLibrary from 'components/SongsLibrary/SongsLibrary';
import { Settings } from 'components/Settings/Settings';
import Users from 'components/Users/Users';
import RequireRole from 'components/PrivateRoute/RequireRole';
import React from 'react';
import { SongsProvider } from 'context/SongsContext';
import { SettingsService } from 'services/SettingsService';
interface ContextType {
    // Układ strun w całej aplikacji: true = cienka struna e na górze (jak w tabulaturze).
    thinStringOnTop: boolean;
    setThinStringOnTop: (value: boolean) => void;
    songBpm: number;
    setSongBpm: React.Dispatch<React.SetStateAction<number>>;
}

export const Context = React.createContext<ContextType>({
    thinStringOnTop: true,
    setThinStringOnTop: () => void 0,
    songBpm: 120,
    setSongBpm: () => void 0,
});

const PlayView: React.FC = () => {
    const { isModalOpen, closeModal, modalContent } = useContext(ModalContext);
    const toolbarRef = useRef<HTMLElement | null>(null);
    const modalRef = useRef<HTMLDivElement | null>(null);
    const [thinStringOnTop, setThinStringOnTopState] = useState(() => new SettingsService().loadThinStringOnTop());
    const [songBpm, setSongBpm] = useState(120);

    const setThinStringOnTop = (value: boolean) => {
        setThinStringOnTopState(value);
        new SettingsService().saveThinStringOnTop(value);
    };

    useEffect(() => {
        if (!isModalOpen || !closeModal) return;

        const handleClickOutside = (event: MouseEvent) => {
            if (
                modalRef.current &&
                !modalRef.current.contains(event.target as Node) &&
                toolbarRef.current &&
                !toolbarRef.current.contains(event.target as Node)
            ) {
                closeModal();
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isModalOpen, closeModal]);

    return (
        <SongsProvider>
            <Context.Provider value={{ thinStringOnTop, setThinStringOnTop, songBpm, setSongBpm }}>
                <div className={styles.app}>
                    <AppHeader ref={toolbarRef} />
                    {isModalOpen && (
                        <Modal ref={modalRef} onClose={closeModal}>
                            {modalContent}
                        </Modal>
                    )}
                    <main className={styles.main}>
                        <Routes>
                            <Route path="/" element={<Navigate to="dashboard" replace />} />
                            <Route path="dashboard" element={<DashboardView />} />
                            <Route path="guitar" element={<Navigate to="/play/dashboard" replace />} />
                            <Route path="guitar/:id" element={<GuitarView />} />
                            <Route path="edit" element={<TablatureEditorView />} />
                            <Route path="edit/:id" element={<TablatureEditorView />} />
                            <Route path="biblioteka" element={<SongsLibrary />} />
                            <Route path="ustawienia" element={<Settings />} />
                            <Route
                                path="kosz"
                                element={
                                    <RequireRole roles={['admin', 'moderator']}>
                                        <SongsLibrary isShowingDeletedSongs />
                                    </RequireRole>
                                }
                            />
                            <Route
                                path="uzytkownicy"
                                element={
                                    <RequireRole roles={['admin']}>
                                        <Users />
                                    </RequireRole>
                                }
                            />
                            <Route path="*" element={<Navigate to="dashboard" replace />} />
                        </Routes>
                    </main>
                </div>
            </Context.Provider>
        </SongsProvider>
    );
};

export default PlayView;
