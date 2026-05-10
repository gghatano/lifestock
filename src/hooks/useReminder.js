import { useEffect, useRef, useState, useCallback } from 'react';

const STORAGE_KEY_PREFIX = 'lifestock_reminder_';
const DEFAULT_TIME = '21:00';

const supportsNotification = () =>
  typeof window !== 'undefined' && 'Notification' in window;

const loadConfig = (userId) => {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${userId || 'guest'}`);
    if (!raw) return { enabled: false, time: DEFAULT_TIME };
    const parsed = JSON.parse(raw);
    return {
      enabled: !!parsed.enabled,
      time: parsed.time || DEFAULT_TIME,
    };
  } catch {
    return { enabled: false, time: DEFAULT_TIME };
  }
};

const saveConfig = (userId, config) => {
  try {
    localStorage.setItem(
      `${STORAGE_KEY_PREFIX}${userId || 'guest'}`,
      JSON.stringify(config)
    );
  } catch {
    // ignore quota errors
  }
};

const computeDelay = (timeStr) => {
  const [hh, mm] = timeStr.split(':').map(Number);
  const now = new Date();
  const next = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hh,
    mm,
    0,
    0
  );
  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1);
  }
  return next.getTime() - now.getTime();
};

export const useReminder = (userId) => {
  const initial = loadConfig(userId);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [time, setTime] = useState(initial.time);
  const [permission, setPermission] = useState(
    supportsNotification() ? Notification.permission : 'unsupported'
  );
  const timerRef = useRef(null);

  // ユーザー切替時に再ロード
  useEffect(() => {
    const c = loadConfig(userId);
    setEnabled(c.enabled);
    setTime(c.time);
  }, [userId]);

  // スケジューリング
  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!enabled || !supportsNotification()) return;
    if (Notification.permission !== 'granted') return;

    const scheduleNext = () => {
      const delay = computeDelay(time);
      timerRef.current = setTimeout(() => {
        try {
          new Notification('LifeStock', {
            body: '今日の習慣を記録しましょう ✨',
            icon: '/icon-192.png',
            tag: 'lifestock-reminder',
          });
        } catch {
          // browsers may block constructor in some contexts
        }
        scheduleNext();
      }, delay);
    };
    scheduleNext();

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [enabled, time]);

  const toggleReminder = useCallback(async () => {
    if (!supportsNotification()) {
      alert('このブラウザは通知をサポートしていません');
      return;
    }
    if (enabled) {
      setEnabled(false);
      saveConfig(userId, { enabled: false, time });
      return;
    }
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
      setPermission(perm);
    }
    if (perm === 'granted') {
      setEnabled(true);
      saveConfig(userId, { enabled: true, time });
    } else {
      setPermission(perm);
    }
  }, [enabled, time, userId]);

  const updateTime = useCallback(
    (newTime) => {
      setTime(newTime);
      saveConfig(userId, { enabled, time: newTime });
    },
    [enabled, userId]
  );

  return {
    enabled,
    time,
    permission,
    toggleReminder,
    setReminderTime: updateTime,
  };
};
