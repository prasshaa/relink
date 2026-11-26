import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { answerCopilot, runConfirmedWrite, type PendingWrite } from "../copilot/answer";
import { GEMINI_MODEL_LABEL } from "../copilot/gemini";
import { devGeminiKey, readSessionGeminiKey, writeSessionGeminiKey } from "../copilot/key";
import { createStore, type Store } from "../domain/store";
import { Button } from "./components/ui/button";

type Evidence = "VERIFIED" | "INFERRED" | "UNKNOWN";
type Chip = { value: string; label: string; evidence: Evidence; source: string };
type ProductId = "MERCHANT_CENTER" | "GA4" | "YOUTUBE";
type Row = {
  accountId: string;
  accountName: string;
  product: ProductId;
  eligibility: Chip;
  relationship: Chip;
  operational: Chip;
  utilization: Chip;
  nextStep: string;
  externalId?: string;
  pendingDays: number | null;
  agencyOwnerName?: string;
  events: { date: string; text: string }[];
  version: number;
  filler: boolean;
};
type AccessUser = { personId: string; name: string; role: string; path: string; direct: boolean };
type Proposal = {
  id: string;
  proposalVersion: number;
  path: string;
  steps: string[];
  approverName?: string;
  draftMessage: string;
  explanation: string;
  accountId: string;
  product: string;
};
type Step = { tool: string; type: "read" | "draft" | "write"; summary: string };
type State = {
  today: string;
  banner: string;
  manager: { name: string; accounts: number };
  heroes: { id: string; name: string; objective: string }[];
  products: Row[];
  insight: { text: string };
  opportunities: Row[];
  access: {
    users: AccessUser[];
    pending: { managerName: string }[];
    slots: string;
    replace: {
      removeManagerName: string;
      lost: { name: string; role: string }[];
      kept: { name: string; path: string }[];
      canConfirm: string[];
      api: string;
    };
    note: string;
    static: string;
  };
  failures: { id: string; situation: string; shows: string; next: string }[];
  audit: { ts: string; tool?: string; decision?: string; result?: string }[];
};

const ACTORS: Record<string, { mc: string; mcName: string; ads: string; adsName: string }> = {
  "acc-aurora": { mc: "priya", mcName: "Priya", ads: "dev", adsName: "Dev" },
  "acc-lotus": { mc: "sora", mcName: "Sora", ads: "lin", adsName: "Lin" },
  "acc-pacific": { mc: "kiran", mcName: "Kiran", ads: "ana", adsName: "Ana" },
};

const IDS: Record<string, string> = {
  "mcc-brightpath": "111-000-0001",
  "acc-aurora": "111-000-0011",
  "acc-lotus": "111-000-0021",
  "acc-pacific": "111-000-0031",
};

type Screen = "products" | "opportunities" | "access" | "phone" | "email" | "overview" | "campaigns";
type Dialog = null | "campaign" | "marketer" | "ga4" | "youtube" | "review";

export function App() {
  const [data, setData] = useState<State | null>(null);
  const [error] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>("opportunities");
  const [accountId, setAccountId] = useState("acc-pacific");
  const [filter, setFilter] = useState("All");
  const [selected, setSelected] = useState<string | null>(null);
  const [oppFilter, setOppFilter] = useState("All");
  const [sort, setSort] = useState<"priority" | "account" | "pending">("priority");
  const [toast, setToast] = useState<string | null>(null);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [handoffNote, setHandoffNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [modelOn, setModelOn] = useState(false);
  const [sessionKey, setSessionKey] = useState("");
  const [answerMode, setAnswerMode] = useState("Rules");
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);
  const [pendingWrites, setPendingWrites] = useState<PendingWrite[]>([]);
  const [viewAs, setViewAs] = useState<"mc" | "ads">("mc");
  const [showRest, setShowRest] = useState(false);
  const [page, setPage] = useState(0);
  const [checked, setChecked] = useState<string[]>([]);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [help, setHelp] = useState(false);
  const [picker, setPicker] = useState(false);
  const pageSize = 10;
  const storeRef = useRef<Store | null>(null);
  if (!storeRef.current) storeRef.current = createStore();
  const store = storeRef.current;

  function refresh() {
    setData(store.view() as unknown as State);
  }

  useEffect(() => {
    setSessionKey(readSessionGeminiKey());
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const accountRows = useMemo(() => (data?.products ?? []).filter((row) => row.accountId === accountId), [data, accountId]);
  const visibleRows = accountRows.filter((row) => {
    if (filter === "Needs attention") return row.operational.value === "NEEDS_ATTENTION" || (row.relationship.value === "ACTIVE" && row.utilization.value === "NOT_ACTIVATED");
    if (filter === "Pending") return row.relationship.value.startsWith("INVITATION_PENDING");
    if (filter === "Recommended") return row.eligibility.value === "RECOMMENDED";
    return true;
  });
  const current = accountRows.find((row) => `${row.accountId}:${row.product}` === selected) ?? null;
  const opportunities = useMemo(() => {
    const rows = (data?.opportunities ?? []).filter((row) => {
      if (oppFilter === "Pending") return row.relationship.value.startsWith("INVITATION_PENDING");
      if (oppFilter === "Not linked") return row.relationship.value === "NOT_LINKED";
      if (oppFilter === "Not activated") return row.utilization.value === "NOT_ACTIVATED";
      return true;
    });
    return [...rows].sort((a, b) => {
      if (sort === "pending") return (b.pendingDays ?? -1) - (a.pendingDays ?? -1);
      if (sort === "account") return a.accountName.localeCompare(b.accountName);
      if (a.filler !== b.filler) return a.filler ? 1 : -1;
      return priority(a) - priority(b);
    });
  }, [data, oppFilter, sort]);
  const heroes = opportunities.filter((row) => !row.filler);
  const rest = opportunities.filter((row) => row.filler);
  const paged = (showRest ? opportunities : heroes).slice(page * pageSize, page * pageSize + pageSize);
  const accountName = data?.heroes.find((item) => item.id === accountId)?.name ?? data?.manager.name ?? "";

  async function ask(utterance: string) {
    setBusy(true);
    setHandoffNote(null);
    setFallbackNote(null);
    setPendingWrites([]);
    setCopilotOpen(true);
    const key = modelOn ? sessionKey || devGeminiKey() : "";
    try {
      const body = await answerCopilot(store, utterance, { apiKey: key || undefined, actorId: "ravi" });
      setSteps(body.steps);
      setProposal(body.proposal);
      setAnswer(body.message);
      setAnswerMode(body.modeLabel);
      setFallbackNote(body.note ?? null);
      setPendingWrites(body.pending);
      refresh();
    } finally {
      setBusy(false);
    }
  }

  async function confirmQueuedWrite() {
    const next = pendingWrites[0];
    if (!next) return;
    setBusy(true);
    try {
      const outcome = await runConfirmedWrite(store, next);
      setSteps((currentSteps) => [...currentSteps, outcome.step]);
      setAnswer(outcome.message);
      if (outcome.proposal) {
        setProposal(outcome.proposal);
        setPendingWrites((queue) => queue.slice(1).filter((item) => item.name !== "create_handoff"));
      } else {
        setPendingWrites((queue) => queue.slice(1));
      }
      if (outcome.handoffMessage) setHandoffNote(outcome.handoffMessage);
      refresh();
      if (next.name === "create_handoff" && outcome.ok) {
        setToast("Handoff saved in this sample. No Merchant Center request exists yet.");
      }
    } finally {
      setBusy(false);
    }
  }

  function confirm() {
    if (!proposal) return;
    setBusy(true);
    const result = store.createHandoff({
      proposalId: proposal.id,
      proposalVersion: proposal.proposalVersion,
      actorId: "ravi",
      idempotencyKey: `ui-${proposal.id}`,
      confirm: true,
    });
    refresh();
    setSteps((currentSteps) => [...currentSteps, { tool: "create_handoff", type: "write", summary: "Saved a local handoff (not sent to Google)" }]);
    setAnswer(null);
    const waiting = "waitingOn" in result ? result.waitingOn : proposal.approverName;
    setHandoffNote(`${"message" in result ? result.message : "Handoff created. No Merchant Center request exists yet."} Waiting on ${waiting}.`);
    setProposal(null);
    setBusy(false);
    setToast("Handoff saved in this sample. No Merchant Center request exists yet.");
  }

  function simulate() {
    setBusy(true);
    const result = store.simulateApproval({ accountId: "acc-aurora", product: "MERCHANT_CENTER", actorId: "ravi" });
    refresh();
    setHandoffNote("message" in result ? result.message : "Simulated.");
    setAccountId("acc-aurora");
    setSelected("acc-aurora:MERCHANT_CENTER");
    setScreen("products");
    setBusy(false);
  }

  function roleAction(step: "propose" | "accept") {
    if (!current) return;
    const actors = ACTORS[current.accountId];
    const actorId = step === "propose" ? actors?.mc ?? "ravi" : actors?.ads ?? "ravi";
    const result = step === "propose"
      ? store.simulatePropose({ accountId: current.accountId, product: current.product, actorId })
      : store.simulateAccept({ accountId: current.accountId, product: current.product, actorId });
    refresh();
    setToast("message" in result ? result.message ?? "Updated the sample." : "Updated the sample.");
  }

  function openProduct(row: Row) {
    setAccountId(row.accountId);
    setSelected(`${row.accountId}:${row.product}`);
    setScreen("products");
  }

  if (!data) refresh();
  if (error || !data) return <p className="p-8 text-sm">{error ?? "Loading the sample…"}</p>;

  return (
    <div className="flex h-screen flex-col bg-white text-[#202124]">
      <header className="flex h-16 items-center gap-3 border-b border-[#dadce0] bg-white px-3">
        <div className="flex items-center gap-2 pr-2">
          <span className="grid h-8 w-8 place-items-center rounded-md bg-[#1a73e8] text-sm font-medium text-white">R</span>
          <span className="font-display text-[18px] leading-none">Relink concept</span>
        </div>
        <div className="relative">
          <button className="flex items-center gap-2 rounded-md px-3 py-1.5 hover:bg-[#f1f3f4]" onClick={() => setPicker((value) => !value)}>
            <span className="text-left">
              <span className="block text-sm font-medium leading-tight">{screen === "products" ? accountName : data.manager.name}</span>
              <span className="block text-xs text-[#5f6368]">{IDS[screen === "products" ? accountId : "mcc-brightpath"]}</span>
            </span>
            <Caret />
          </button>
          {picker && (
            <div className="absolute left-0 top-12 z-30 w-64 rounded-lg border border-[#dadce0] bg-white py-1 shadow-[0_1px_2px_rgba(60,64,67,.3),0_2px_6px_rgba(60,64,67,.15)]">
              <button className="block w-full px-4 py-2 text-left text-sm hover:bg-[#f8f9fa]" onClick={() => { setScreen("opportunities"); setPicker(false); }}>
                {data.manager.name}<span className="block text-xs text-[#5f6368]">{IDS["mcc-brightpath"]}</span>
              </button>
              {data.heroes.map((item) => (
                <button key={item.id} className="block w-full px-4 py-2 text-left text-sm hover:bg-[#f8f9fa]" onClick={() => { setAccountId(item.id); setScreen("products"); setPicker(false); }}>
                  {item.name}<span className="block text-xs text-[#5f6368]">{IDS[item.id]}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <span className="rounded-full border border-[#dadce0] px-2 py-0.5 text-[11px] text-[#5f6368]">Concept, not a Google product</span>
        <div className="ml-auto flex items-center gap-1 text-[#5f6368]">
          <IconButton label="Search" onClick={() => setToast("Search is not part of this sample.")}><SearchIcon /></IconButton>
          <IconButton label="Help" onClick={() => setHelp((value) => !value)}><HelpIcon /></IconButton>
        </div>
        {help && <p className="absolute right-4 top-14 z-30 w-64 rounded-lg border border-[#dadce0] bg-white p-3 text-xs leading-relaxed text-[#3c4043] shadow-[0_1px_2px_rgba(60,64,67,.3),0_2px_6px_rgba(60,64,67,.15)]">Simulated data as of {data.today}. Nothing here is sent to Google.</p>}
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[200px_minmax(0,1fr)]">
        <nav className="border-r border-[#dadce0] bg-white py-2">
          <RailItem icon={<GridIcon />} label="Overview" current={screen === "overview"} onClick={() => setScreen("overview")} />
          <RailItem icon={<BarsIcon />} label="Campaigns" current={screen === "campaigns"} onClick={() => setScreen("campaigns")} />
          <div className="mx-3 my-2 hidden text-[11px] font-medium uppercase tracking-wide text-[#5f6368] md:block">Tools</div>
          <RailItem icon={<LinkIcon />} label="Connected products" current={screen === "products"} onClick={() => setScreen("products")} />
          <RailItem icon={<ListIcon />} label="Opportunities" current={screen === "opportunities"} onClick={() => setScreen("opportunities")} />
          <RailItem icon={<ShieldIcon />} label="Access & security" current={screen === "access"} onClick={() => setScreen("access")} />
          <RailItem icon={<SparkIcon />} label="Co-pilot" current={copilotOpen} onClick={() => setCopilotOpen((value) => !value)} />
          <div className="mx-3 my-2 hidden text-[11px] font-medium uppercase tracking-wide text-[#5f6368] md:block">Simulated</div>
          <RailItem icon={<PhoneIcon />} label="Notification" current={screen === "phone"} onClick={() => setScreen("phone")} />
          <RailItem icon={<MailIcon />} label="Reminder email" current={screen === "email"} onClick={() => setScreen("email")} />
        </nav>
        <div className={`grid min-h-0 ${copilotOpen && screen !== "phone" ? "grid-cols-[minmax(0,1fr)_300px]" : "grid-cols-1"}`}>
          <main className="min-w-0 overflow-auto bg-white">
            {screen === "products" && (
              <Products
                rows={visibleRows}
                accountName={accountName}
                customerId={IDS[accountId]}
                filter={filter}
                checked={checked}
                onCheck={setChecked}
                onFilter={setFilter}
                onSelect={(row) => setSelected(`${row.accountId}:${row.product}`)}
              />
            )}
            {screen === "opportunities" && (
              <Opportunities
                manager={data.manager.name}
                insight={data.insight.text}
                heroes={heroes}
                rows={showRest ? paged : heroes}
                restCount={rest.length}
                showRest={showRest}
                filter={oppFilter}
                page={page}
                pageSize={pageSize}
                total={showRest ? opportunities.length : heroes.length}
                checked={checked}
                onCheck={setChecked}
                onFilter={setOppFilter}
                onSort={setSort}
                onPage={setPage}
                onToggleRest={() => { setShowRest((value) => !value); setPage(0); }}
                onAsk={() => void ask("Find clients that could benefit from Merchant Center.")}
                onOpen={openProduct}
                onReminder={() => {
                  store.sendReminder({ accountId: "acc-lotus", product: "MERCHANT_CENTER", actorId: "meera" });
                  refresh();
                  setScreen("email");
                }}
                onHandoff={() => void ask("Prepare the Merchant Center linking handoff for Aurora.")}
              />
            )}
            {screen === "access" && <Access access={data.access} audit={data.audit} />}
            {screen === "overview" && <Placeholder title="Overview" body="Campaign performance stays in Google Ads. This concept starts at Tools, Connected products." onGo={() => setScreen("opportunities")} />}
            {screen === "campaigns" && <Placeholder title="Campaigns" body="No campaigns are edited here. A product link is useful only after a campaign uses it." onGo={() => setScreen("products")} />}
            {screen === "phone" && <Phone onOpen={() => { setAccountId("acc-lotus"); setSelected("acc-lotus:MERCHANT_CENTER"); setScreen("products"); setToast("Opened Lotus Tea. Nothing was changed."); }} />}
            {screen === "email" && <Email onOpen={() => { setAccountId("acc-lotus"); setSelected("acc-lotus:MERCHANT_CENTER"); setScreen("products"); setToast("Opened the link. Nothing was changed."); }} />}
          </main>
          {copilotOpen && screen !== "phone" && (
            <Copilot
              steps={steps}
              proposal={proposal}
              answer={answer}
              note={handoffNote}
              fallbackNote={fallbackNote}
              answerMode={answerMode}
              busy={busy}
              modelOn={modelOn}
              hasSessionKey={sessionKey.length > 0}
              devKey={devGeminiKey().length > 0}
              pending={pendingWrites[0] ?? null}
              onToggleModel={setModelOn}
              onSaveKey={(value) => {
                writeSessionGeminiKey(value);
                setSessionKey(value.trim());
              }}
              onClearKey={() => {
                writeSessionGeminiKey("");
                setSessionKey("");
              }}
              onClose={() => setCopilotOpen(false)}
              onAsk={(utterance) => void ask(utterance)}
              onConfirm={() => void confirm()}
              onConfirmPending={() => void confirmQueuedWrite()}
              onSimulate={() => void simulate()}
            />
          )}
        </div>
      </div>
      {current && (
        <Drawer
          row={current}
          viewAs={viewAs}
          failures={data.failures}
          onClose={() => setSelected(null)}
          onViewAs={setViewAs}
          onRole={(step) => void roleAction(step)}
          onDialog={setDialog}
        />
      )}
      {dialog && (
        <ConfirmDialog
          title={dialogTitle(dialog)}
          body={dialogBody(dialog)}
          onClose={() => setDialog(null)}
          onConfirm={() => {
            setToast(dialogToast(dialog));
            setDialog(null);
          }}
        />
      )}
      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded bg-[#323232] px-4 py-3 text-sm text-white shadow-[0_1px_3px_rgba(60,64,67,.3),0_4px_8px_rgba(60,64,67,.15)]">
          {toast}
        </div>
      )}
    </div>
  );
}

function Products(props: {
  rows: Row[];
  accountName: string;
  customerId: string;
  filter: string;
  checked: string[];
  onCheck: (ids: string[]) => void;
  onFilter: (filter: string) => void;
  onSelect: (row: Row) => void;
}) {
  return (
    <section>
      <PageHeader
        crumb="Tools › Linked accounts › Connected products"
        title="Connected products"
        subtitle={`${props.accountName} · ${props.customerId}`}
        action={<Button onClick={() => props.onSelect(props.rows[0]!)}>Review links</Button>}
      />
      <FilterBar value={props.filter} options={["All", "Needs attention", "Pending", "Recommended"]} onChange={props.onFilter} />
      <div className="overflow-auto">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-white text-xs text-[#5f6368] shadow-[inset_0_-1px_0_#dadce0]">
            <tr>
              <th className="w-10 px-3 py-2"><input aria-label="Select all products" type="checkbox" checked={props.checked.length === props.rows.length && props.rows.length > 0} onChange={() => props.onCheck(props.checked.length ? [] : props.rows.map((row) => row.product))} /></th>
              <th className="px-3 py-2 font-medium">Product</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Fit</th>
              <th className="px-3 py-2 font-medium">Use</th>
              <th className="px-3 py-2 font-medium">Evidence</th>
              <th className="px-3 py-2 font-medium">Next</th>
            </tr>
          </thead>
          <tbody>
            {props.rows.map((row) => (
              <tr key={row.product} className="cursor-pointer border-t border-[#dadce0] hover:bg-[#f8f9fa]" onClick={() => props.onSelect(row)}>
                <td className="px-3 py-2" onClick={(event) => event.stopPropagation()}>
                  <input aria-label={`Select ${label(row.product)}`} type="checkbox" checked={props.checked.includes(row.product)} onChange={() => props.onCheck(props.checked.includes(row.product) ? props.checked.filter((id) => id !== row.product) : [...props.checked, row.product])} />
                </td>
                <td className="px-3 py-2 font-medium text-[#1a73e8]">{label(row.product)}</td>
                <td className="px-3 py-2"><StatusDot row={row} /></td>
                <td className="px-3 py-2 text-[#3c4043]">{row.eligibility.value === "CONTEXT_DEPENDENT" ? "If you add video" : row.eligibility.label}</td>
                <td className="px-3 py-2 text-[#3c4043]">{plainUse(row)}</td>
                <td className="px-3 py-2"><EvidenceWord evidence={leadEvidence(row).evidence} source={humanize(leadEvidence(row).source)} /></td>
                <td className="px-3 py-2 text-[#1a73e8]">{row.nextStep}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <TableFooter from={props.rows.length ? 1 : 0} to={props.rows.length} total={props.rows.length} />
    </section>
  );
}

function Opportunities(props: {
  manager: string;
  insight: string;
  heroes: Row[];
  rows: Row[];
  restCount: number;
  showRest: boolean;
  filter: string;
  page: number;
  pageSize: number;
  total: number;
  checked: string[];
  onCheck: (ids: string[]) => void;
  onFilter: (filter: string) => void;
  onSort: (sort: "priority" | "account" | "pending") => void;
  onPage: (page: number) => void;
  onToggleRest: () => void;
  onAsk: () => void;
  onOpen: (row: Row) => void;
  onReminder: () => void;
  onHandoff: () => void;
}) {
  return (
    <section>
      <PageHeader crumb="Tools › Linked accounts › Opportunities" title="Opportunities" subtitle={`${props.manager} · 30 accounts`} action={<Button onClick={props.onAsk}>Ask co-pilot</Button>} />
      <p className="px-6 pb-3 text-sm text-[#5f6368]">{props.insight}</p>
      <div className="grid gap-3 px-6 pb-4 md:grid-cols-3">
        <SummaryCard title="Aurora Retail" problem="Merchant Center is not linked." impact="Shopping ads cannot run." action="Prepare handoff" onClick={props.onHandoff} />
        <SummaryCard title="Lotus Tea" problem="Invitation pending 9 days." impact="The product list is waiting on an Ads admin." action="Send reminder" onClick={props.onReminder} />
        <SummaryCard title="Pacific Bikes" problem="Link is on. No campaign uses it." impact="The catalogue is connected and unused." action="Activate" onClick={() => props.onOpen(props.heroes.find((row) => row.accountId === "acc-pacific") ?? props.heroes[0]!)} />
      </div>
      <FilterBar value={props.filter} options={["All", "Not linked", "Pending", "Not activated"]} onChange={props.onFilter} />
      <div className="overflow-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-white text-xs text-[#5f6368] shadow-[inset_0_-1px_0_#dadce0]">
            <tr>
              <th className="w-10 px-3 py-2"><input aria-label="Select all opportunities" type="checkbox" /></th>
              <th className="px-3 py-2 font-medium"><button onClick={() => props.onSort("account")}>Account</button></th>
              <th className="px-3 py-2 font-medium">Product</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Use</th>
              <th className="px-3 py-2 font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {props.rows.map((row) => (
              <tr key={`${row.accountId}-${row.product}`} className="border-t border-[#dadce0] hover:bg-[#f8f9fa]">
                <td className="px-3 py-2"><input aria-label={`Select ${row.accountName}`} type="checkbox" checked={props.checked.includes(row.accountId)} onChange={() => props.onCheck(props.checked.includes(row.accountId) ? props.checked.filter((id) => id !== row.accountId) : [...props.checked, row.accountId])} /></td>
                <td className="px-3 py-2">
                  <span className="font-medium">{row.accountName}</span>
                  {!row.filler && <span className="ml-2 rounded-full bg-[#e8f0fe] px-2 py-0.5 text-[11px] font-medium text-[#174ea6]">Recommended</span>}
                </td>
                <td className="px-3 py-2">{label(row.product)}</td>
                <td className="px-3 py-2"><StatusDot row={row} /></td>
                <td className="px-3 py-2">{plainUse(row)}</td>
                <td className="whitespace-nowrap px-3 py-2">
                  {row.accountId === "acc-aurora" && <Button size="sm" onClick={props.onHandoff}>Prepare handoff</Button>}
                  {row.accountId === "acc-lotus" && <Button size="sm" variant="outline" onClick={props.onReminder}>Send reminder</Button>}
                  {row.accountId === "acc-pacific" && <Button size="sm" variant="outline" onClick={() => props.onOpen(row)}>Activate</Button>}
                  {row.filler && <Button size="sm" variant="ghost" onClick={() => props.onOpen(row)}>Open</Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between border-t border-[#dadce0] px-4 py-2 text-xs text-[#5f6368]">
        <button className="text-[#1a73e8]" onClick={props.onToggleRest}>{props.showRest ? "Hide other accounts" : `Show ${props.restCount} other accounts`}</button>
        <span>
          {props.total === 0 ? "0" : `${props.page * props.pageSize + 1}–${Math.min(props.total, (props.page + 1) * props.pageSize)}`} of {props.total}
          <button className="ml-3 disabled:opacity-40" disabled={props.page === 0} onClick={() => props.onPage(props.page - 1)}>Prev</button>
          <button className="ml-2 disabled:opacity-40" disabled={(props.page + 1) * props.pageSize >= props.total} onClick={() => props.onPage(props.page + 1)}>Next</button>
        </span>
      </div>
    </section>
  );
}

function DrawerActions(props: {
  row: Row;
  viewAs: "mc" | "ads";
  actors?: { mcName: string; adsName: string };
  onViewAs: (role: "mc" | "ads") => void;
  onRole: (step: "propose" | "accept") => void;
  onDialog: (dialog: Dialog) => void;
}) {
  const { row } = props;
  const linked = row.relationship.value === "ACTIVE" || row.relationship.value === "AUTO_LINKED_BM";
  const pending = row.relationship.value.startsWith("INVITATION_PENDING");
  const unlinked = row.relationship.value === "NOT_LINKED" || row.relationship.value === "REJECTED";
  if (row.product === "MERCHANT_CENTER") {
    return (
      <div className="mt-2">
        {(unlinked || pending) && props.actors && (
          <>
            <p className="text-xs text-[#5f6368]">View as <span className="rounded bg-[#f1f3f4] px-1">SIMULATED</span></p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button className={`rounded-full border px-3 py-1 text-xs ${props.viewAs === "mc" ? "border-[#1a73e8] bg-[#e8f0fe] text-[#174ea6]" : "border-[#dadce0]"}`} onClick={() => props.onViewAs("mc")}>Merchant Center admin {props.actors.mcName}</button>
              <button className={`rounded-full border px-3 py-1 text-xs ${props.viewAs === "ads" ? "border-[#1a73e8] bg-[#e8f0fe] text-[#174ea6]" : "border-[#dadce0]"}`} onClick={() => props.onViewAs("ads")}>Ads admin {props.actors.adsName}</button>
            </div>
          </>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {unlinked && props.viewAs === "mc" && <Button size="sm" onClick={() => props.onRole("propose")}>Propose</Button>}
          {pending && props.viewAs === "ads" && <Button size="sm" onClick={() => props.onRole("accept")}>Accept</Button>}
          {linked && row.utilization.value === "NOT_ACTIVATED" && <Button size="sm" onClick={() => props.onDialog("campaign")}>Set up product-based campaign</Button>}
          {linked && row.utilization.value !== "NOT_ACTIVATED" && <Button size="sm" variant="outline" onClick={() => props.onDialog("campaign")}>Set up product-based campaign</Button>}
          <Button size="sm" variant="outline" onClick={() => props.onDialog("marketer")}>Assign to technical marketer</Button>
        </div>
      </div>
    );
  }
  if (row.product === "GA4") {
    if (unlinked) return <div className="mt-3"><Button size="sm" onClick={() => props.onDialog("ga4")}>Ask an Ads admin</Button><p className="mt-2 text-[#5f6368]">Analytics has no waiting invitation. An admin on both sides finishes the link.</p></div>;
    if (row.operational.value === "NEEDS_ATTENTION") return <div className="mt-3"><Button size="sm" onClick={() => props.onDialog("review")}>Review the drop</Button></div>;
    return <p className="mt-2 text-[#5f6368]">The website connection is already in place. There is no proposal to send.</p>;
  }
  if (unlinked && row.eligibility.value !== "NOT_RELEVANT") return <div className="mt-3"><Button size="sm" onClick={() => props.onDialog("youtube")}>Request channel link</Button><p className="mt-2 text-[#5f6368]">Started in Ads, the channel owner approves. Started in YouTube Studio, an Ads admin approves.</p></div>;
  if (pending) return <p className="mt-2 text-[#5f6368]">A request is already out. The channel owner still has to accept.</p>;
  return <p className="mt-2 text-[#5f6368]">Video is not part of this account's plan, so there is nothing to propose.</p>;
}

function Drawer(props: {
  row: Row;
  viewAs: "mc" | "ads";
  failures: State["failures"];
  onClose: () => void;
  onViewAs: (role: "mc" | "ads") => void;
  onRole: (step: "propose" | "accept") => void;
  onDialog: (dialog: Dialog) => void;
}) {
  const actors = ACTORS[props.row.accountId];
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={props.onClose}>
      <aside className="h-full w-full max-w-[420px] overflow-auto bg-white shadow-[0_8px_10px_rgba(60,64,67,.15)]" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between border-b border-[#dadce0] px-5 py-4">
          <div>
            <h2 className="font-display text-lg">{label(props.row.product)} {props.row.externalId ?? ""}</h2>
            <p className="text-xs text-[#5f6368]">{props.row.accountName}</p>
          </div>
          <button className="text-sm text-[#1a73e8]" onClick={props.onClose}>Close</button>
        </div>
        <div className="space-y-5 px-5 py-4 text-sm">
          <section>
            <h3 className="text-xs font-medium uppercase tracking-wide text-[#5f6368]">What happened</h3>
            <ul className="mt-2 space-y-1">{props.row.events.length ? props.row.events.map((event) => <li key={event.text}>{event.date}: {event.text}</li>) : <li>No link event yet.</li>}</ul>
          </section>
          <section>
            <h3 className="text-xs font-medium uppercase tracking-wide text-[#5f6368]">What's happening</h3>
            <p className="mt-2">{plainHappening(props.row)}</p>
          </section>
          <section>
            <h3 className="text-xs font-medium uppercase tracking-wide text-[#5f6368]">What can I do</h3>
            <DrawerActions {...props} actors={actors} />
          </section>
          <details className="rounded border border-[#dadce0] p-3">
            <summary className="cursor-pointer text-[#1a73e8]">Evidence</summary>
            <dl className="mt-2 space-y-2 text-xs text-[#3c4043]">
              <EvidenceLine title="Link" chip={props.row.relationship} />
              <EvidenceLine title="Health" chip={props.row.operational} />
              <EvidenceLine title="Use" chip={props.row.utilization} />
            </dl>
          </details>
          <details>
            <summary className="cursor-pointer text-sm text-[#1a73e8]">Failure states</summary>
            <ul className="mt-2 space-y-2 text-xs text-[#3c4043]">
              {props.failures.map((item) => <li key={item.id}><span className="font-medium">{item.situation}.</span> {item.shows} {item.next}</li>)}
            </ul>
          </details>
        </div>
      </aside>
    </div>
  );
}

function Access({ access, audit }: { access: State["access"]; audit: State["audit"] }) {
  return (
    <section>
      <PageHeader crumb="Access & security" title="Access and agency switch" subtitle="Pacific Bikes · static preview" action={null} />
      <div className="space-y-4 px-6 pb-8">
        <p className="rounded border border-[#dadce0] bg-[#f8f9fa] px-3 py-2 text-sm">{access.static}</p>
        <div className="grid gap-3 md:grid-cols-4">
          <Node title="Brightpath Media" body="Ravi admin, Meera standard, Sam standard, Tara read-only" />
          <Node title="Owner MCC" body="Kiran admin. Owner of Pacific Bikes." />
          <Node title="Reporting Tool MCC" body="reports-svc, read-only" />
          <Node title="Pacific Bikes" body={`Ana, direct admin. Slots ${access.slots}. ${access.pending.map((item) => item.managerName).join(", ")} invitation pending.`} />
        </div>
        <p className="text-sm text-[#5f6368]">{access.note}</p>
        <h2 className="font-display text-base">Who can get in</h2>
        <table className="w-full border-collapse text-left text-sm">
          <thead className="text-xs text-[#5f6368]"><tr><th className="border-b border-[#dadce0] py-2 font-medium">Person</th><th className="border-b border-[#dadce0] py-2 font-medium">Path</th><th className="border-b border-[#dadce0] py-2 font-medium">Role</th></tr></thead>
          <tbody>
            {access.users.map((user) => (
              <tr key={user.personId} className="border-t border-[#dadce0] hover:bg-[#f8f9fa]">
                <td className="py-2">{user.name}</td>
                <td className="py-2">{user.path}</td>
                <td className="py-2">{roleWord(user.role)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h2 className="font-display text-base">Replace {access.replace.removeManagerName}</h2>
        <p className="text-sm">Removes {access.replace.lost.map((person) => person.name).join(", ")}. They have no other path. {access.replace.kept.map((person) => person.name).join(", ")} keep access.</p>
        <p className="text-sm">Who can confirm: {access.replace.canConfirm.join(". ")}</p>
        <p className="text-xs text-[#5f6368]">Recorded equivalent: {access.replace.api}. Moving the reporting manager under the owner is not offered.</p>
        <h2 className="font-display text-base">Recent audit</h2>
        <ul className="text-xs text-[#5f6368]">{audit.length ? audit.map((entry) => <li key={entry.ts}>{entry.tool} · {entry.decision}</li>) : <li>No calls yet.</li>}</ul>
      </div>
    </section>
  );
}

function Copilot(props: {
  steps: Step[];
  proposal: Proposal | null;
  answer: string | null;
  note: string | null;
  fallbackNote: string | null;
  answerMode: string;
  busy: boolean;
  modelOn: boolean;
  hasSessionKey: boolean;
  devKey: boolean;
  pending: PendingWrite | null;
  onToggleModel: (on: boolean) => void;
  onSaveKey: (value: string) => void;
  onClearKey: () => void;
  onClose: () => void;
  onAsk: (utterance: string) => void;
  onConfirm: () => void;
  onConfirmPending: () => void;
  onSimulate: () => void;
}) {
  const [text, setText] = useState("Find Merchant Center gaps");
  const [draftKey, setDraftKey] = useState("");
  const selectedMode = props.modelOn && (props.hasSessionKey || props.devKey) ? GEMINI_MODEL_LABEL : "Rules mode";
  return (
    <aside className="flex min-h-0 flex-col border-l border-[#dadce0] bg-white">
      <div className="flex items-center justify-between border-b border-[#dadce0] px-4 py-3">
        <h2 className="font-display text-base">Co-pilot</h2>
        <button className="text-sm text-[#1a73e8]" onClick={props.onClose}>Hide</button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">
        <div className="rounded-lg border border-[#dadce0] p-3">
          <label className="flex items-center justify-between gap-3 text-xs">
            <span className="font-medium">Model mode</span>
            <input aria-label="Model mode" type="checkbox" checked={props.modelOn} onChange={(event) => props.onToggleModel(event.target.checked)} />
          </label>
          <p className="mt-1 text-[11px] text-[#5f6368]">{selectedMode}</p>
          {props.modelOn && (
            <form
              className="mt-2 space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!draftKey.trim()) return;
                props.onSaveKey(draftKey);
                setDraftKey("");
              }}
            >
              <input
                className="w-full rounded border border-[#dadce0] px-2 py-1 text-xs"
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder="Gemini API key, this tab only"
                aria-label="Gemini API key"
                value={draftKey}
                onChange={(event) => setDraftKey(event.target.value)}
              />
              <div className="flex gap-2">
                <Button size="sm" type="submit" disabled={!draftKey.trim()}>Save key</Button>
                {props.hasSessionKey && (
                  <Button size="sm" type="button" variant="outline" onClick={props.onClearKey}>Clear</Button>
                )}
              </div>
            </form>
          )}
          {props.modelOn && props.hasSessionKey && <p className="mt-2 text-[11px] text-[#5f6368]">Key stored for this tab only.</p>}
          {props.modelOn && props.devKey && !props.hasSessionKey && <p className="mt-2 text-[11px] text-[#5f6368]">Using the local dev key. It is not in the public build.</p>}
        </div>
        <p className="text-xs leading-relaxed text-[#5f6368]">Drafts stay here until you confirm. Confirm does not create a Google link.</p>
        {props.fallbackNote && <p className="rounded bg-[#fef7e0] px-2 py-1 text-xs leading-relaxed text-[#b06000]">{props.fallbackNote}</p>}
        {props.answer && <p className="text-sm leading-relaxed">{props.answer}</p>}
        {(props.answer || props.steps.length > 0) && (
          <details className="text-sm">
            <summary className="cursor-pointer text-[#1a73e8]">How I got this</summary>
            <p className="mt-2 text-xs text-[#5f6368]">{props.answerMode}</p>
            <ol className="mt-2 space-y-2">
              {props.steps.map((step, index) => (
                <li key={`${step.tool}-${index}`}>
                  {step.summary}
                  <div className="font-mono text-[11px] text-[#5f6368]">{step.tool}</div>
                </li>
              ))}
            </ol>
          </details>
        )}
        {props.pending && (
          <article className="rounded-lg border border-[#dadce0] p-3 text-sm">
            <div className="text-xs font-medium uppercase tracking-wide text-[#b06000]">Confirmation required</div>
            <p className="mt-2 text-[#3c4043]">
              {props.pending.name === "prepare_link_request"
                ? "Run the draft for prepare_link_request. Nothing is sent to Google."
                : "Save a local handoff with create_handoff. This does not create a Google or Merchant Center request."}
            </p>
            <Button className="mt-3" size="sm" disabled={props.busy} onClick={props.onConfirmPending}>Confirm</Button>
          </article>
        )}
        {props.proposal && (
          <article className="rounded-lg border border-[#dadce0] p-3 text-sm shadow-[0_1px_2px_rgba(60,64,67,.15)]">
            <div className="text-xs font-medium uppercase tracking-wide text-[#b06000]">Approval required</div>
            <dl className="mt-2 space-y-1">
              <div className="flex justify-between gap-3"><dt className="text-[#5f6368]">Account</dt><dd>{accountLabel(props.proposal.accountId)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-[#5f6368]">Product</dt><dd>{label(props.proposal.product)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-[#5f6368]">Who must approve</dt><dd>{props.proposal.approverName}</dd></div>
            </dl>
            <p className="mt-2 text-[#3c4043]">
              {props.proposal.accountId === "acc-aurora" && props.proposal.product === "MERCHANT_CENTER"
                ? `Next step: ${props.proposal.approverName} proposes the link. An Ads admin accepts it.`
                : props.proposal.explanation}
            </p>
            <Button className="mt-3" size="sm" disabled={props.busy} onClick={props.onConfirm}>Confirm</Button>
          </article>
        )}
        {props.note && (
          <article className="rounded-lg border border-[#dadce0] bg-[#f8f9fa] p-3 text-sm">
            <p>{props.note}</p>
            <Button className="mt-3" size="sm" variant="outline" onClick={props.onSimulate}>Simulate approval (SIMULATED)</Button>
          </article>
        )}
      </div>
      <form className="border-t border-[#dadce0] p-3" onSubmit={(event) => { event.preventDefault(); props.onAsk(text); }}>
        <input className="w-full rounded border border-[#dadce0] px-3 py-2 text-sm" value={text} onChange={(event) => setText(event.target.value)} />
        <Button className="mt-2" size="sm" disabled={props.busy} type="submit">Ask</Button>
      </form>
    </aside>
  );
}

function Phone({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="flex h-full items-center justify-center bg-[#f8f9fa]">
      <div className="w-[300px] rounded-[28px] border border-[#dadce0] bg-white p-4 shadow-[0_1px_3px_rgba(60,64,67,.3),0_4px_8px_rgba(60,64,67,.15)]">
        <div className="text-center text-xs text-[#5f6368]">9:41</div>
        <article className="mt-4 rounded-lg border border-[#dadce0] p-3">
          <div className="text-[11px] text-[#5f6368]">Relink concept · SIMULATED</div>
          <p className="mt-2 text-sm">Lotus Tea's Merchant Center invitation is still pending. Review the next step?</p>
          <Button className="mt-3" size="sm" onClick={onOpen}>Review</Button>
        </article>
      </div>
    </div>
  );
}

function Email({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="mx-auto max-w-xl p-6">
      <article className="rounded-lg border border-[#dadce0] bg-white p-5 shadow-[0_1px_2px_rgba(60,64,67,.15)]">
        <p className="text-xs text-[#5f6368]">To: Lotus Tea Ads admin · SIMULATED</p>
        <h1 className="font-display mt-3 text-xl">A link is waiting</h1>
        <p className="mt-3 text-sm leading-relaxed">A Merchant Center link from Lotus Tea's Merchant Center account is waiting for your acceptance in Google Ads.</p>
        <Button className="mt-4" onClick={onOpen}>Review in Google Ads</Button>
      </article>
    </div>
  );
}

function PageHeader({ crumb, title, subtitle, action }: { crumb: string; title: string; subtitle: string; action: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 px-6 pb-3 pt-5">
      <div>
        <p className="text-xs text-[#5f6368]">{crumb}</p>
        <h1 className="font-display mt-1 text-[22px] font-normal">{title}</h1>
        <p className="text-sm text-[#5f6368]">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

function FilterBar({ value, options, onChange }: { value: string; options: string[]; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2 border-y border-[#dadce0] bg-[#f8f9fa] px-4 py-2">
      <div className="relative">
        <button className="rounded-full border border-[#dadce0] bg-white px-3 py-1 text-xs" onClick={() => setOpen((item) => !item)}>Add filter</button>
        {open && (
          <div className="absolute left-0 top-8 z-20 w-44 rounded-lg border border-[#dadce0] bg-white py-1 shadow-[0_1px_2px_rgba(60,64,67,.3),0_2px_6px_rgba(60,64,67,.15)]">
            {options.map((option) => (
              <button key={option} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-[#f8f9fa]" onClick={() => { onChange(option); setOpen(false); }}>{option}</button>
            ))}
          </div>
        )}
      </div>
      {value !== "All" && <button className="rounded-full bg-[#e8f0fe] px-3 py-1 text-xs text-[#174ea6]" onClick={() => onChange("All")}>{value} ×</button>}
    </div>
  );
}

function TableFooter({ from, to, total }: { from: number; to: number; total: number }) {
  return <div className="border-t border-[#dadce0] px-4 py-2 text-right text-xs text-[#5f6368]">{from}–{to} of {total}</div>;
}

function StatusDot({ row }: { row: Row }) {
  const status = linkWord(row);
  const color = status === "Linked" ? "bg-[#188038]" : status === "Pending" || status === "Needs admin" ? "bg-[#e37400]" : "bg-[#9aa0a6]";
  return <span className="inline-flex items-center gap-2 whitespace-nowrap"><span className={`h-2 w-2 rounded-full ${color}`} />{status}</span>;
}

function EvidenceWord({ evidence, source }: { evidence: Evidence; source: string }) {
  const word = evidence === "VERIFIED" ? "Verified" : evidence === "INFERRED" ? "Inferred" : "Unknown";
  const hint = evidence === "VERIFIED" ? "Read from the sample record." : evidence === "INFERRED" ? "Judged from a change in the numbers, not from a single field." : "Not enough information to say.";
  return <span className="text-[#3c4043]" title={`${hint} ${source}`}>{word}</span>;
}

function EvidenceLine({ title, chip }: { title: string; chip: Chip }) {
  const word = chip.evidence === "VERIFIED" ? "Verified" : chip.evidence === "INFERRED" ? "Inferred" : "Unknown";
  return <div><dt className="font-medium">{title} · {word}</dt><dd className="text-[#5f6368]">{humanize(chip.source)}</dd></div>;
}

function SummaryCard({ title, problem, impact, action, onClick }: { title: string; problem: string; impact: string; action: string; onClick: () => void }) {
  return (
    <article className="rounded-lg border border-[#dadce0] bg-white p-3 shadow-[0_1px_2px_rgba(60,64,67,.08)]">
      <h3 className="font-display text-sm">{title}</h3>
      <p className="mt-1 text-sm">{problem}</p>
      <p className="mt-1 text-xs text-[#5f6368]">{impact}</p>
      <button className="mt-2 text-sm font-medium text-[#1a73e8]" onClick={onClick}>{action}</button>
    </article>
  );
}

function dialogTitle(dialog: Exclude<Dialog, null>): string {
  if (dialog === "campaign") return "Set up a product-based campaign";
  if (dialog === "ga4") return "Ask an Ads admin";
  if (dialog === "youtube") return "Request a channel link";
  if (dialog === "review") return "Review the sales drop";
  return "Assign to a technical marketer";
}

function dialogBody(dialog: Exclude<Dialog, null>): string {
  if (dialog === "campaign") return "This would create a Shopping campaign that uses this Merchant Center account. Simulated. No campaign is created.";
  if (dialog === "ga4") return "This would hand the website link to an Ads admin. Analytics does not use a waiting invitation. Simulated. Nothing is sent.";
  if (dialog === "youtube") return "This would ask the channel owner to accept a link started in Ads. Simulated. Nothing is sent.";
  if (dialog === "review") return "This would open the recent drop in website sales for a person to check. Simulated. No change is made.";
  return "This would ask the technical marketer to check the product feed. Simulated. No email is sent.";
}

function dialogToast(dialog: Exclude<Dialog, null>): string {
  if (dialog === "campaign") return "Simulated. No Shopping campaign was created.";
  if (dialog === "ga4") return "Simulated. No invitation was created.";
  if (dialog === "youtube") return "Simulated. No channel request was sent.";
  if (dialog === "review") return "Simulated. Nothing was changed.";
  return "Simulated. No assignment was sent.";
}

function ConfirmDialog({ title, body, onClose, onConfirm }: { title: string; body: string; onClose: () => void; onConfirm: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-[0_1px_3px_rgba(60,64,67,.3),0_4px_8px_rgba(60,64,67,.15)]" onClick={(event) => event.stopPropagation()}>
        <h2 className="font-display text-lg">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-[#3c4043]">{body}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={onConfirm}>Continue</Button>
        </div>
      </div>
    </div>
  );
}

function Placeholder({ title, body, onGo }: { title: string; body: string; onGo: () => void }) {
  return (
    <section className="px-6 py-8">
      <h1 className="font-display text-[22px] font-normal">{title}</h1>
      <p className="mt-2 max-w-xl text-sm text-[#5f6368]">{body}</p>
      <Button className="mt-4" variant="outline" onClick={onGo}>Go to the concept</Button>
    </section>
  );
}

function RailItem({ icon, label: text, current, onClick }: { icon: ReactNode; label: string; current: boolean; onClick: () => void }) {
  return (
    <button className={`mx-2 mb-1 flex w-[calc(100%-16px)] items-center gap-3 rounded-full px-3 py-2 text-left text-sm ${current ? "bg-[#e8f0fe] font-medium text-[#174ea6]" : "text-[#3c4043] hover:bg-[#f1f3f4]"}`} onClick={onClick}>
      <span className="text-[#5f6368]">{icon}</span>
      <span>{text}</span>
    </button>
  );
}

function IconButton({ label: text, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button aria-label={text} className="grid h-10 w-10 place-items-center rounded-full hover:bg-[#f1f3f4]" onClick={onClick}>{children}</button>;
}

function Node({ title, body }: { title: string; body: string }) {
  return <article className="rounded-lg border border-[#dadce0] p-3"><h3 className="text-sm font-medium">{title}</h3><p className="mt-1 text-xs leading-relaxed text-[#5f6368]">{body}</p></article>;
}

function accountLabel(id: string): string {
  if (id === "acc-aurora") return "Aurora Retail";
  if (id === "acc-lotus") return "Lotus Tea";
  if (id === "acc-pacific") return "Pacific Bikes";
  return id;
}

function label(product: string): string {
  if (product === "MERCHANT_CENTER") return "Merchant Center";
  if (product === "GA4") return "GA4";
  if (product === "MANAGER") return "Manager";
  return "YouTube";
}

function linkWord(row: Row): string {
  if (row.relationship.value === "ACTIVE" || row.relationship.value === "AUTO_LINKED_BM") return "Linked";
  if (row.relationship.value === "REJECTED") return "Needs admin";
  if (row.relationship.value.startsWith("INVITATION_PENDING")) return "Pending";
  return "Not linked";
}

function plainUse(row: Row): string {
  if (row.product === "MERCHANT_CENTER" && row.utilization.value === "NOT_ACTIVATED") return "Not used by any Shopping campaign";
  if (row.product === "MERCHANT_CENTER" && row.utilization.value === "IN_USE") return "Used by a Shopping campaign";
  if (row.product === "GA4" && row.utilization.value === "IN_USE") return "Website sales are coming in";
  if (row.product === "GA4" && row.operational.value === "NEEDS_ATTENTION") return "Sales dropped after a site move";
  if (row.operational.value === "AWAITING_DATA") return "Waiting for the first sale";
  if (row.utilization.value === "NOT_APPLICABLE") return "—";
  return row.utilization.label;
}

function plainHappening(row: Row): string {
  if (row.product === "MERCHANT_CENTER" && row.utilization.value === "NOT_ACTIVATED") return "The link is on, and no Shopping campaign uses this product list.";
  if (row.product === "MERCHANT_CENTER" && row.relationship.value === "NOT_LINKED") return "Merchant Center is not connected, so shopping ads have no catalogue.";
  if (row.relationship.value.startsWith("INVITATION_PENDING")) return `Someone still has to accept. This has been waiting ${row.pendingDays ?? "several"} days.`;
  if (row.product === "GA4" && row.operational.value === "NEEDS_ATTENTION") return "Website sales fell to zero between 19 and 26 Nov, after a site move on 12 Nov.";
  if (row.operational.value === "AWAITING_DATA") return "The website connection is on. No sales have arrived yet.";
  if (row.product === "GA4" && row.utilization.value === "IN_USE") return "Website sales are arriving and can be used for bidding.";
  if (row.product === "YOUTUBE" && row.relationship.value === "NOT_LINKED") return row.eligibility.value === "NOT_RELEVANT" ? "Video is not part of this account's plan." : "The channel is not connected.";
  return "Nothing else is waiting on this link.";
}

function leadEvidence(row: Row): Chip {
  if (row.operational.evidence === "INFERRED") return row.operational;
  if (row.utilization.evidence === "INFERRED") return row.utilization;
  return row.relationship;
}

function humanize(source: string): string {
  return source
    .replaceAll("campaign.shopping_setting.merchant_id", "the Shopping campaign's merchant account")
    .replaceAll("product_link_invitation", "the link invitation")
    .replaceAll("product_link", "the product link")
    .replaceAll("primary_for_goal", "primary for the goal");
}

function priority(row: Row): number {
  if (row.accountId === "acc-aurora") return 0;
  if (row.accountId === "acc-lotus") return 1;
  if (row.accountId === "acc-pacific") return 2;
  return 3;
}

function roleWord(role: string): string {
  if (role === "ADMIN") return "Admin";
  if (role === "STANDARD") return "Standard";
  if (role === "READ_ONLY") return "Read-only";
  return role;
}

function Caret() {
  return <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#5f6368" d="M7 10l5 5 5-5z" /></svg>;
}
function SearchIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#5f6368" d="M15.5 14h-.8l-.3-.3a6.5 6.5 0 1 0-.7.7l.3.3v.8l5 5 1.5-1.5-5-5zm-6 0A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14z" /></svg>;
}
function HelpIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#5f6368" d="M12 2a10 10 0 1 0 .01 20.01A10 10 0 0 0 12 2zm1 15h-2v-2h2zm1.1-6.5-.9.9A2 2 0 0 0 12.5 14h-1v-.5a2.5 2.5 0 0 1 .7-1.8l1.2-1.2a1.5 1.5 0 1 0-2.6-1 1 1 0 0 1-2 .1 3.5 3.5 0 1 1 6.3 2.1z" /></svg>;
}
function GridIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z" /></svg>;
}
function BarsIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 19h4V5H4zm6 0h4V9h-4zm6 0h4v-7h-4z" /></svg>;
}
function LinkIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 12a4 4 0 0 1 4-4h3V6h-3a6 6 0 0 0 0 12h3v-2h-3a4 4 0 0 1-4-4zm8-4h-3v2h3a4 4 0 0 1 0 8h-3v2h3a6 6 0 0 0 0-12z" /></svg>;
}
function ListIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 6h16v2H4zm0 5h16v2H4zm0 5h10v2H4z" /></svg>;
}
function ShieldIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" /></svg>;
}
function SparkIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2l1.6 5.2L19 9l-5.4 1.8L12 16l-1.6-5.2L5 9l5.4-1.8z" /></svg>;
}
function PhoneIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm5 18a1.2 1.2 0 1 0 0-2.4A1.2 1.2 0 0 0 12 20z" /></svg>;
}
function MailIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5L4 8V6l8 5 8-5z" /></svg>;
}
