import { useRef, useCallback, useEffect } from 'react';

// Akcja wykonuje się raz po wciśnięciu, a przy przytrzymaniu powtarza co `interval` ms.
// Zdarzenia pointer obsługują jednocześnie mysz i dotyk (wcześniej na telefonie przytrzymanie nie działało).
export const useHoldPress = (action: () => void, delay = 300, interval = 100) => {
    const timeoutRef = useRef<NodeJS.Timeout>();
    const intervalRef = useRef<NodeJS.Timeout>();
    const actionRef = useRef(action);

    useEffect(() => {
        actionRef.current = action;
    }, [action]);

    const stop = useCallback(() => {
        clearTimeout(timeoutRef.current);
        clearInterval(intervalRef.current);
    }, []);

    const start = useCallback(
        (event: React.PointerEvent) => {
            if (event.pointerType === 'mouse' && event.button !== 0) return;
            stop();
            actionRef.current();
            timeoutRef.current = setTimeout(() => {
                intervalRef.current = setInterval(() => actionRef.current(), interval);
            }, delay);
        },
        [delay, interval, stop],
    );

    useEffect(() => stop, [stop]);

    return {
        onPointerDown: start,
        onPointerUp: stop,
        onPointerLeave: stop,
        onPointerCancel: stop,
        // Przytrzymanie palcem nie otwiera menu kontekstowego.
        onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
    };
};
