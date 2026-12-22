import { TaskFormDialog } from "@/components/task-form";
import { QuickTask, TasksKanban } from "@/components/tasks-kanban";
import { Num } from "@/components/motion/num";
import { Hero } from "@/components/ui/hero";
import { getActiveCompanies, getTasks } from "@/lib/queries";
import { todayISO } from "@/lib/format";
import { toTaskItem } from "@/lib/serialize";

export const dynamic = "force-dynamic";

export default async function TarefasPage() {
  const [allTasks, companies] = await Promise.all([getTasks(), getActiveCompanies()]);
  const items = allTasks.map(toTaskItem);
  const today = todayISO();
  const companyOptions = companies.map((c) => ({ id: c.id, name: c.name }));

  const open = items.filter((t) => t.status !== "CONCLUIDA");
  const late = open.filter((t) => t.dueDate && t.dueDate < today).length;
  const forToday = open.filter((t) => t.dueDate === today).length;
  const resumo = [
    late > 0 && `${late} ${late === 1 ? "atrasada" : "atrasadas"}`,
    forToday > 0 && `${forToday} para hoje`,
  ].filter(Boolean);

  return (
    <div className="page">
      <Hero
        eyebrow={resumo.length ? resumo.join(", ") : "Nada atrasado"}
        title={
          open.length ? (
            <>
              <Num value={open.length} /> {open.length === 1 ? "tarefa aberta" : "tarefas abertas"}
            </>
          ) : (
            "Tudo feito"
          )
        }
        actions={<TaskFormDialog companies={companyOptions} />}
      >
        <QuickTask />
      </Hero>
      <TasksKanban tasks={items} companies={companyOptions} />
    </div>
  );
}
