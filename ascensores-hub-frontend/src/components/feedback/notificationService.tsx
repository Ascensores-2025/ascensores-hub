import { App } from 'antd';
import { useEffect } from 'react';
import { subscribeToNotices } from './notifications';

export function NotificationService() {
  const { notification } = App.useApp();
  useEffect(() => subscribeToNotices(({ type, title, description }) => {
    notification[type]({ title, description, placement: 'topRight' });
  }), [notification]);
  return null;
}
