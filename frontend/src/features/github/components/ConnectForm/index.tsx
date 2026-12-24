import { ExternalLink } from 'lucide-react';
import { useId, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { AnchorButton, Button } from '../../../../components/ui/Button';
import { Field, FormError } from '../../../../components/ui/Field';
import { Input, Select } from '../../../../components/ui/Input';
import { Switch } from '../../../../components/ui/Switch';
import { useToast } from '../../../../hooks/useToast';
import { connectGitHub, type GitHubRepo } from '../../../../services/api/github';
import { useGitHubError } from '../../hooks/useGitHubError';
import { useGitHubMutation } from '../../hooks/useGitHubMutation';
import { looksLikeToken, tokenUrl } from '../../lib/tokenUrl';
import * as S from './style';

type Props = {
  project: string;
  host: string;
  /** The ones to choose from; with only one there is nothing to choose. */
  repos: GitHubRepo[];
  onDone?: () => void;
  onCancel?: () => void;
};

/** Connect a repo with a token, or change it: how to get one on GitHub, and where it goes. */
export function ConnectForm({ project, host, repos, onDone, onCancel }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorText = useGitHubError();
  const [name, setName] = useState(repos[0]!.name);
  const [token, setToken] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [writes, setWrites] = useState(false);
  const steps = useId();
  const repo = repos.find((r) => r.name === name) ?? repos[0]!;
  const connect = useGitHubMutation(
    () => connectGitHub(project, repo.name, token.trim()),
    (connection) => {
      setToken('');
      toast(t('github.connectedToast', { repo: connection.full_name }));
      onDone?.();
    },
    { quiet: true },
  );
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const bad = !looksLikeToken(token.trim());
    setInvalid(bad);
    if (!bad) connect.mutate(undefined);
  };

  return (
    <S.Form onSubmit={submit} aria-label={t('github.connectTitle')}>
      {repos.length > 1 ? (
        <Field label={t('github.repo')}>
          <Select value={repo.name} onChange={(e) => setName(e.target.value)}>
            {repos.map((r) => (
              <option key={r.name} value={r.name}>
                {r.full_name}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <S.Repo>{repo.full_name}</S.Repo>
      )}
      <section aria-labelledby={steps}>
        <S.StepsTitle id={steps}>{t('github.how')}</S.StepsTitle>
        <S.Writes>
          <Switch checked={writes} onChange={setWrites}>
            {t('github.writes')}
          </Switch>
        </S.Writes>
        <S.Steps>
          <li>
            <span>{t('github.step1')}</span>
            <AnchorButton
              href={tokenUrl(host, repo.full_name, project, writes)}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink aria-hidden />
              {t('github.create')}
            </AnchorButton>
          </li>
          <li>
            <span>
              <Trans i18nKey="github.step2" values={{ repo: repo.full_name }}>
                <b />
                <b />
                <code />
              </Trans>
            </span>
          </li>
          <li>
            <span>
              <Trans i18nKey="github.step3">
                <b />
              </Trans>
            </span>
          </li>
        </S.Steps>
        <S.Note>{t(writes ? 'github.permissionsWrite' : 'github.permissions')}</S.Note>
        <S.Note>{t('github.org')}</S.Note>
      </section>
      <Field
        label={t('github.token')}
        hint={t('github.tokenHint')}
        error={invalid ? t('github.notAToken') : null}
      >
        <Input
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="github_pat_…"
          value={token}
          invalid={invalid}
          onChange={(e) => {
            setToken(e.target.value);
            setInvalid(false);
          }}
        />
      </Field>
      <FormError>{connect.error ? errorText(connect.error) : null}</FormError>
      <S.Actions>
        <Button type="submit" variant="primary" disabled={!token.trim() || connect.isPending}>
          {connect.isPending ? t('github.connecting') : t('github.connect')}
        </Button>
        {onCancel && <Button onClick={onCancel}>{t('common.cancel')}</Button>}
      </S.Actions>
    </S.Form>
  );
}
