import { useQuery } from '@tanstack/react-query';
import { createLink, useRouterState } from '@tanstack/react-router';
import {
  Blocks,
  Bot,
  BookOpen,
  CalendarRange,
  CircleCheckBig,
  CircleHelp,
  Component,
  FlaskConical,
  Inbox,
  LayoutDashboard,
  NotebookPen,
  Plug,
  Plus,
  Puzzle,
  Shield,
  Ticket,
  Workflow,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApprovals } from '../../../features/approvals/lib/approvals';
import { CreateProjectModal } from '../../../features/projects/components/CreateProjectModal';
import { useMe } from '../../../hooks/useMe';
import { useSuiteApps } from '../../../hooks/useSuiteApps';
import { fetchProjects, projectKeys } from '../../../services/api/projects';
import { Logo } from '../../icons/Logo';
import { InkAside } from '../AppSidebar';
import * as S from '../AppSidebar/style';
import { DocsLinks } from './components/DocsLinks';
import { ProfileMenu } from './components/ProfileMenu';
import * as L from './style';

const NavLink = createLink(S.NavLink);
const SectionLink = createLink(L.SectionLink);
const OrgLink = createLink(L.Org);

type Props = { open: boolean; onClose: () => void };

/** The one sidebar of the app (ui.md, Navegación, option A): To approve, Planning, Tickets and
 * Docs; the Agents group; projects; saved views; Help, Radi and MCP and the person at the bottom. Inside
 * Docs it also lists Docs' own places. Radi lives in its own button, not here (RAD-185). */
export function AppNav({ open, onClose }: Props) {
  const { t } = useTranslation();
  const me = useMe();
  const apps = useSuiteApps();
  const inDocs = useRouterState({
    select: (s) => s.location.pathname === '/folio' || s.location.pathname.startsWith('/folio/'),
  });
  const { data: projects = [], isSuccess } = useQuery({
    queryKey: projectKeys.list(false),
    queryFn: () => fetchProjects(false),
  });
  const [creating, setCreating] = useState(false);
  const { items: approvals } = useApprovals();
  const waiting = (kind: string) => approvals.filter((a) => a.kind === kind).length;
  const count = (n: number) => n > 0 && <L.Count>{n}</L.Count>;
  const newProject = () => {
    onClose();
    setCreating(true);
  };

  return (
    <>
      <S.Scrim $open={open} onClick={onClose} />
      <InkAside $open={open} onClick={(e) => (e.target as HTMLElement).closest('a') && onClose()}>
        <OrgLink to="/approvals">
          <Logo size={26} />
          <span>{t('app.name')}</span>
        </OrgLink>

        <S.Section aria-label={t('nav.mainNav')}>
          <NavLink to="/approvals" data-tour="nav.approvals">
            <CircleCheckBig />
            <span>{t('nav.approvals')}</span>
            {count(approvals.length)}
          </NavLink>
          <NavLink to="/notebook" data-tour="nav.notebook">
            <NotebookPen />
            <span>{t('nav.notebook')}</span>
          </NavLink>
          <NavLink to="/planning" data-tour="nav.planning">
            <CalendarRange />
            <span>{t('nav.planning')}</span>
          </NavLink>
          <NavLink to="/tickets" data-tour="nav.tickets">
            <Ticket />
            <span>{t('nav.tickets')}</span>
          </NavLink>
          {apps.includes('folio') && (
            <NavLink to="/folio" data-tour="nav.docs">
              <BookOpen />
              <span>{t('nav.docs')}</span>
              {count(waiting('docs'))}
            </NavLink>
          )}
          {inDocs && <DocsLinks />}
        </S.Section>

        <S.Section aria-label={t('nav.agentsGroup')}>
          <S.SectionTitle>{t('nav.agentsGroup')}</S.SectionTitle>
          <NavLink to="/agents" data-tour="nav.agents">
            <Bot />
            <span>{t('nav.agents')}</span>
          </NavLink>
          <NavLink to="/skills" data-tour="nav.skills">
            <Puzzle />
            <span>{t('skills.title')}</span>
            {count(waiting('skill'))}
          </NavLink>
          <NavLink to="/prompts" search={{}}>
            <FlaskConical />
            <span>{t('prompts.title')}</span>
            {count(waiting('prompt'))}
          </NavLink>
          <NavLink to="/flows" search={{}} data-tour="nav.flows">
            <Workflow />
            <span>{t('nav.flows')}</span>
          </NavLink>
          <NavLink to="/components" search={{}} data-tour="nav.ui-kit">
            <Component />
            <span>{t('uiKit.title')}</span>
          </NavLink>
        </S.Section>

        <S.Section aria-label={t('nav.projects')}>
          <L.SectionHead>
            <SectionLink to="/" activeOptions={{ exact: true }} data-tour="nav.projects">
              {t('nav.projects')}
            </SectionLink>
            {me.is_instance_admin && (
              <L.Add
                type="button"
                aria-label={t('nav.newProject')}
                title={t('nav.newProject')}
                onClick={newProject}
                data-tour="nav.new-project"
              >
                <Plus />
              </L.Add>
            )}
          </L.SectionHead>
          {isSuccess && projects.length === 0 && me.is_instance_admin && (
            <L.NavButton as="button" type="button" onClick={newProject}>
              <Plus />
              <span>{t('nav.firstProject')}</span>
            </L.NavButton>
          )}
          {projects.map((project) => (
            <NavLink
              key={project.key}
              to="/p/$key/board"
              params={{ key: project.key }}
              search={{}}
              activeOptions={{ includeSearch: false }}
            >
              <S.ProjectKey $color={project.color}>{project.key}</S.ProjectKey>
              <span>{project.name}</span>
            </NavLink>
          ))}
        </S.Section>

        <S.Section aria-label={t('nav.savedViews')}>
          <S.SectionTitle>{t('nav.savedViews')}</S.SectionTitle>
          <NavLink to="/me/tickets" search={{ t: undefined }} data-tour="nav.my-tickets">
            <Inbox />
            <span>{t('nav.myTickets')}</span>
          </NavLink>
          <NavLink to="/views" data-tour="nav.views">
            <Blocks />
            <span>{t('nav.customViews')}</span>
          </NavLink>
          <NavLink to="/dashboards" data-tour="nav.dashboards">
            <LayoutDashboard />
            <span>{t('nav.dashboards')}</span>
          </NavLink>
        </S.Section>

        <S.Spacer />
        <S.Section aria-label={t('nav.settings')}>
          <NavLink to="/help" data-tour="nav.help">
            <CircleHelp />
            <span>{t('help.title')}</span>
          </NavLink>
          <NavLink to="/me" data-tour="nav.radi-mcp">
            <Plug />
            <span>{t('nav.radiMcp')}</span>
          </NavLink>
          {me.is_instance_admin && (
            <NavLink to="/admin" search={{ tab: undefined }} data-tour="nav.admin">
              <Shield />
              <span>{t('nav.admin')}</span>
            </NavLink>
          )}
        </S.Section>
        <ProfileMenu />
      </InkAside>
      {me.is_instance_admin && <CreateProjectModal open={creating} onOpenChange={setCreating} />}
    </>
  );
}
