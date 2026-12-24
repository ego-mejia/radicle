import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import { Select } from '../../../../../../components/ui/Input';
import type { useSolver } from '../../../../hooks/useSolver';
import * as S from '../../style';

type Props = { solver: ReturnType<typeof useSolver>; project: string };

/** Which steps solve a ticket: a flow like any other, so they are changed in Flows. */
export function Solver({ solver, project }: Props) {
  const { t } = useTranslation();
  const { flow, flows, create, creating, loading } = solver;
  if (loading) return null;
  return (
    <S.Group>
      <h3>{t('planning.canvas.solver.title')}</h3>
      {flow ? (
        <>
          <Select
            aria-label={t('planning.canvas.solver.title')}
            value={flow.slug}
            onChange={(e) => solver.pick(e.target.value)}
          >
            {flows.map((f) => (
              <option key={f.slug} value={f.slug}>
                {f.name}
              </option>
            ))}
          </Select>
          <S.Muted>
            {t('planning.canvas.solver.help')}{' '}
            <Link to="/flows/$slug" params={{ slug: flow.slug }} search={{ project }}>
              {t('planning.canvas.solver.edit')}
            </Link>
          </S.Muted>
        </>
      ) : (
        <S.Muted>{t('planning.canvas.solver.none')}</S.Muted>
      )}
      {create && (
        <Button size={flow && 'sm'} onClick={create} disabled={creating}>
          {t('planning.canvas.solver.create')}
        </Button>
      )}
    </S.Group>
  );
}
