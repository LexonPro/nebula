export async function requestNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }

  if (Notification.permission === 'granted') {
    return true;
  }

  if (Notification.permission !== 'denied') {
    const permission = await Notification.requestPermission();
    return permission === 'granted';
  }

  return false;
}

export function scheduleReminder(habitName: string, time: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return;

  const now = new Date();
  const scheduledTime = new Date();
  scheduledTime.setHours(hours, minutes, 0, 0);

  let delay = scheduledTime.getTime() - now.getTime();
  if (delay < 0) {
    delay += 24 * 60 * 60 * 1000;
  }

  return window.setTimeout(() => {
    new Notification('Habit Reminder', {
      body: `Time to: ${habitName}`,
      icon: '/favicon.svg',
    });
  }, delay);
}
