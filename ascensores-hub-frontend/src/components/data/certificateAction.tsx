import { FilePdfOutlined } from '@ant-design/icons';
import { Button, type ButtonProps } from 'antd';

export function CertificateAction({ reference, onClick, size }: {
  reference: string | number;
  onClick: () => void;
  size?: ButtonProps['size'];
}) {
  const label = `Ver certificado PDF ${reference}`;
  return (
    <Button
      type="text"
      size={size}
      icon={<FilePdfOutlined aria-hidden="true" style={{ fontSize: 18 }} />}
      aria-label={label}
      title={label}
      onClick={onClick}
    />
  );
}
