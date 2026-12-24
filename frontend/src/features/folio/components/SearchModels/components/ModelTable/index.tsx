import { useTranslation } from 'react-i18next';
import * as S from './style';

const COLUMNS = ['model', 'size', 'languages', 'license'] as const;

/** The head shared by the models Radicle downloads and the ones Ollama runs. */
export function ModelTable({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <S.Scroll>
      <S.Table>
        <thead>
          <tr>
            {COLUMNS.map((c) => (
              <th key={c}>{t(`folio.searchModels.columns.${c}`)}</th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </S.Table>
    </S.Scroll>
  );
}
