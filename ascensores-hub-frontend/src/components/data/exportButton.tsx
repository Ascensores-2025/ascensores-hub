import { Button, Dropdown } from 'antd';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';

export function ExportButton({
  disabled,
  onExcel,
  onPdf,
}: {
  disabled: boolean;
  onExcel: () => void;
  onPdf: () => void;
}) {
  return (
    <Dropdown
      trigger={['click']}
      disabled={disabled}
      menu={{
        items: [
          {
            key: 'excel',
            label: 'Exportar a Excel',
            icon: <FileSpreadsheet size={16} aria-hidden="true" />,
          },
          { key: 'pdf', label: 'Exportar a PDF', icon: <FileText size={16} aria-hidden="true" /> },
        ],
        onClick: ({ key }) => (key === 'excel' ? onExcel() : onPdf()),
      }}
    >
      <Button size="large" icon={<Download size={15} aria-hidden="true" />} disabled={disabled}>
        Exportar
      </Button>
    </Dropdown>
  );
}
