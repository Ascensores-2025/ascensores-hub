export type NoticeType = 'success' | 'error' | 'warning' | 'info';
export type Notice = { type: NoticeType; title: string; description?: string };
const eventName = 'ascensores:notification';

export const notify = {
  show(notice: Notice) {
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(eventName, { detail: notice }));
  },
  success(title: string, description?: string) { this.show({ type: 'success', title, description }); },
  error(title: string, description?: string) { this.show({ type: 'error', title, description }); },
  warning(title: string, description?: string) { this.show({ type: 'warning', title, description }); },
  info(title: string, description?: string) { this.show({ type: 'info', title, description }); },
};

export function subscribeToNotices(listener: (notice: Notice) => void) {
  const handler = (event: Event) => listener((event as CustomEvent<Notice>).detail);
  window.addEventListener(eventName, handler);
  return () => window.removeEventListener(eventName, handler);
}
