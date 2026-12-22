"use client";

import { useOptimistic, useTransition } from "react";
import { toggleTask } from "@/lib/actions/tasks";
import { Check } from "@/components/motion/check";
import { TaskFormDialog, type TaskFormData } from "@/components/task-form";
import { PRIORITY_LABEL } from "@/components/status-maps";
import { dateShort, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface TaskItemData extends TaskFormData {
  id: number;
  title: string;
  priority: string;
  status: string;
  companyName?: string | null;
  companyColor?: string | null;
}

/** Linha de tarefa: a caixa conclui, o texto abre para editar. */
export function TaskItem({
  task,
  companies,
}: {
  task: TaskItemData;
  companies: { id: number; name: string }[];
}) {
  const [, startTransition] = useTransition();
  const [done, setDone] = useOptimistic(task.status === "CONCLUIDA");
  const overdue = !done && task.dueDate && task.dueDate < todayISO();
  const urgent = !done && (task.priority === "URGENTE" || task.priority === "ALTA");

  return (
    <div className="flex items-start gap-3 rounded-[15px] bg-soft px-3.5 py-3">
      <Check
        on={done}
        aria-label={`${done ? "Reabrir" : "Concluir"} ${task.title}`}
        onClick={() =>
          startTransition(async () => {
            setDone(!done);
            await toggleTask(task.id, !done);
          })
        }
      />
      <TaskFormDialog
        companies={companies}
        initial={task}
        trigger={
          <button type="button" className="min-w-0 flex-1 cursor-pointer text-left">
            <span className="risca font-semibold leading-snug [overflow-wrap:anywhere]" data-on={done ? "1" : undefined}>
              {task.title}
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[14px] text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                {task.companyColor && (
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: task.companyColor }} />
                )}
                {task.companyName ?? "Pessoal"}
              </span>
              {task.dueDate && (
                <span className={cn(overdue && "font-bold text-coral")}>
                  {overdue ? "atrasada, " : ""}
                  {dateShort(task.dueDate)}
                </span>
              )}
              <span className={cn(urgent && "font-bold text-coral")}>
                {PRIORITY_LABEL[task.priority] ?? task.priority}
              </span>
            </span>
          </button>
        }
      />
    </div>
  );
}
