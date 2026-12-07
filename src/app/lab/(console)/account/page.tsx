import { requireResearcherPage } from "@/lib/server/auth";
import { PageTitle, Panel } from "@/components/lab/ui";
import { ActionButton, ActionForm } from "@/components/lab/Actions";

export const metadata = { title: "Account" };

export default async function Account() {
  const r = await requireResearcherPage();
  return (
    <>
      <PageTitle title="Account" sub={`${r.displayName} · ${r.email}`} />
      <div className="grid max-w-3xl gap-6">
        <Panel title="Change password" note="Changing your password signs out your other sessions.">
          <ActionForm path="/api/lab/password" submit="Change password" fields={[{ name: "current", label: "Current password", type: "password" }, { name: "next", label: "New password", type: "password" }]} />
        </Panel>
        <Panel title="Sessions" note="Sessions expire after 12 hours, or after 60 minutes without activity.">
          <ActionButton path="/api/lab/sessions" body={{ revokeOthers: true }} label="Sign out all other sessions" />
        </Panel>
      </div>
    </>
  );
}
