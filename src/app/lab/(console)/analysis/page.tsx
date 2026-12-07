import { getExperiment } from "@/lib/server/ops";
import { outcomesUnblinded } from "@/lib/lifecycle";
import { PageTitle, Panel, Blinded } from "@/components/lab/ui";

export const metadata = { title: "Analysis" };

export default async function Analysis() {
  const exp = await getExperiment();
  const unlocked = outcomesUnblinded(exp.lifecycleState);
  return (
    <>
      <PageTitle title="Statistical analysis centre" sub="Analysis runs locally with the reproducible Python pipeline; the website supplies analysis-ready data." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Status">
          {unlocked ? <p className="notice notice-ok">Analysis is unlocked. Download the full main-study package from Exports and run the pipeline.</p> : <Blinded what="Comparative results" />}
          <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-sm text-ink-2">
            <li>Close collection at the preregistered target (Protocol → COLLECTION_CLOSED).</li>
            <li>Record a decision for every data-quality flag (Data quality).</li>
            <li>Freeze the dataset (Protocol → DATASET_FROZEN). The allocation seed fingerprint is fixed in the manifest.</li>
            <li>Unlock analysis (Protocol → ANALYSIS_UNLOCKED), then export the full package.</li>
          </ol>
        </Panel>
        <Panel title="Run the pipeline">
          <pre className="overflow-x-auto rounded-[10px] bg-sunken p-3 text-xs">{`pip install -r analysis_environment_requirements.txt
python statistical_analysis.py --data path/to/export-folder --out results/`}</pre>
          <p className="mt-3 text-sm text-ink-2">Produces <span className="kbd">results_tables.xlsx</span>, <span className="kbd">publication_figures/</span> and <span className="kbd">analysis_report.md</span> with confirmatory, secondary and exploratory analyses clearly separated.</p>
        </Panel>
      </div>
    </>
  );
}
