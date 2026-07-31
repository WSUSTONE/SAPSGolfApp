import { Box, Tooltip } from '@mui/material';
import type { ComboHoleInfo } from '../hooks/useComboTeeSources';

/**
 * Small colored dot marking which tee box a hole is played from on a combo tee.
 * Renders nothing when info is null (i.e. not a combo tee). Tooltip = tee name;
 * a red ring flags an ambiguous / no-match hole (data worth an admin glance).
 */
export function ComboHoleDot({ info, size = 8 }: { info: ComboHoleInfo | null; size?: number }) {
  if (!info) return null;
  const title =
    info.status === 'none'
      ? 'No matching tee for this hole (yardage mismatch)'
      : `Tee: ${info.name}${info.status === 'ambiguous' ? ' (ambiguous — multiple tees share this yardage)' : ''}`;
  return (
    <Tooltip title={title} arrow>
      <Box
        component="span"
        aria-label={`Tee ${info.name}`}
        sx={{
          display: 'inline-block',
          width: size,
          height: size,
          borderRadius: '50%',
          bgcolor: info.color,
          verticalAlign: 'middle',
          border: info.status !== 'ok' ? '1.5px solid #dc2626' : '1px solid rgba(0,0,0,0.2)',
          boxSizing: 'border-box',
        }}
      />
    </Tooltip>
  );
}
