import { FilterChip } from './filterControls';
import { DatePicker } from 'antd';
import dayjs from 'dayjs';
import esES from 'antd/es/date-picker/locale/es_ES';
import 'dayjs/locale/es';
import { selectedPeriods, type PeriodSelection } from '../../utils/periodFilters';
import './periodPicker.css';

export function PeriodPicker({
  value,
  onChange,
  label = 'Períodos',
  placeholder = 'Todos los períodos',
  minDate,
  picker = 'month',
  monthOnly = false,
  allowedYears,
  disabled = false,
}: {
  value: PeriodSelection;
  onChange: (periods: string[]) => void;
  label?: string;
  placeholder?: string;
  minDate?: string;
  picker?: 'month' | 'year';
  monthOnly?: boolean;
  allowedYears?: number[];
  disabled?: boolean;
}) {
  const storageFormat = picker === 'year' ? 'YYYY' : 'YYYY-MM';
  return (
    <DatePicker<dayjs.Dayjs, true>
      multiple
      disabled={disabled}
      needConfirm={false}
      picker={picker}
      pickerValue={monthOnly ? dayjs('2000-01-01').locale('es') : undefined}
      locale={esES}
      aria-label={label}
      size="middle"
      variant="outlined"
      tagRender={(tag) => <FilterChip {...tag} />}
      minDate={minDate ? dayjs(minDate) : undefined}
      disabledDate={allowedYears ? (date) => !allowedYears.includes(date.year()) : undefined}
      format={picker === 'year' ? 'YYYY' : monthOnly ? 'MMMM' : 'MM/YYYY'}
      placeholder={placeholder}
      value={selectedPeriods(value).map((period) =>
        dayjs(picker === 'year' ? `${period}-01-01` : `${period}-01`).locale('es'),
      )}
      onChange={(dates) =>
        onChange(
          [
            ...new Set(
              (dates ?? [])
                .filter((date) => !allowedYears || allowedYears.includes(date.year()))
                .map((date) => date.format(storageFormat)),
            ),
          ].sort(),
        )
      }
      allowClear
      maxTagCount={1}
      className="shared-period-picker"
      classNames={{
        popup: {
          root: monthOnly ? 'shared-period-popup shared-month-only-popup' : 'shared-period-popup',
        },
      }}
      renderExtraFooter={() =>
        picker === 'year'
          ? 'Selecciona uno o varios años.'
          : 'Selecciona uno o varios meses. Pulsa de nuevo para quitar uno.'
      }
    />
  );
}
