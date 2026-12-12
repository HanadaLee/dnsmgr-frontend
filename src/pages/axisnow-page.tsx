import { Navigate, useParams, useSearchParams } from "react-router-dom";

import { PageHeader } from "@/components/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AxisNowDomainsPage } from "@/pages/axisnow-domains-page";
import { AxisNowEipsPage } from "@/pages/axisnow-eips-page";
import { AxisNowRulesPage } from "@/pages/axisnow-rules-page";
import { AxisNowTagsPage } from "@/pages/axisnow-tags-page";

export function AxisNowPage() {
  const { section } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab");
  const accountId = Number(params.get("accountId"));
  const domainUuid = params.get("domainUuid") ?? "";
  const domain = params.get("domain")?.trim();
  if (!section && (tab === "tags" || tab === "eips")) {
    return <Navigate replace to={{ pathname: "/axisnow/resources", search: params.toString() }} />;
  }
  if (section === "resources") {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader eyebrow="AxisNow" title="资源管理" />
        <Tabs value={tab === "tags" ? "tags" : "eips"} onValueChange={(value) => setParams({ tab: value })}>
          <TabsList variant="line" aria-label="资源类型">
            <TabsTrigger value="eips">EIP 管理</TabsTrigger>
            <TabsTrigger value="tags">标签管理</TabsTrigger>
          </TabsList>
          <TabsContent value="eips"><AxisNowEipsPage key={params.toString()} /></TabsContent>
          <TabsContent value="tags"><AxisNowTagsPage /></TabsContent>
        </Tabs>
      </div>
    );
  }
  if (section) return <Navigate replace to="/axisnow" />;
  const rules = accountId > 0 && Boolean(domainUuid);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="AxisNow" title={rules ? domain || "路由规则" : "路由调度"} />
      {rules ? <AxisNowRulesPage key={domainUuid} accountId={accountId} domainUuid={domainUuid} /> : <AxisNowDomainsPage />}
    </div>
  );
}
