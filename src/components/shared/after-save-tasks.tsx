"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export type AfterSaveTask = {
  hasProblems: boolean;
  run: (savedRecordId: string) => Promise<void>;
};

type RegisterAfterSaveTask = (key: string, task: AfterSaveTask | null) => void;

const AfterSaveTasksContext = createContext<RegisterAfterSaveTask | null>(null);

const MISSING_PROVIDER_MESSAGE =
  "useAfterSaveTask necesita un AfterSaveTasksProvider.";

// Un formulario guarda primero y recién después corre lo que dejaron registrado sus partes (RF-ADJ-01).
export function useAfterSaveTasks() {
  const [tasks, setTasks] = useState<ReadonlyMap<string, AfterSaveTask>>(
    () => new Map(),
  );

  const register = useCallback<RegisterAfterSaveTask>((key, task) => {
    setTasks((current) => {
      const next = new Map(current);
      if (task) {
        next.set(key, task);
      } else {
        next.delete(key);
      }
      return next;
    });
  }, []);

  const hasProblems = [...tasks.values()].some((task) => task.hasProblems);

  async function runAll(savedRecordId: string): Promise<void> {
    const results = await Promise.allSettled(
      [...tasks.values()].map((task) => task.run(savedRecordId)),
    );
    for (const result of results) {
      if (result.status === "rejected") {
        console.error("Falló una tarea posterior al guardado.", result.reason);
      }
    }
  }

  return { register, hasProblems, runAll };
}

export function AfterSaveTasksProvider({
  register,
  children,
}: {
  register: RegisterAfterSaveTask;
  children: ReactNode;
}) {
  return (
    <AfterSaveTasksContext value={register}>{children}</AfterSaveTasksContext>
  );
}

export function useAfterSaveTask({ hasProblems, run }: AfterSaveTask): void {
  const register = useContext(AfterSaveTasksContext);
  if (!register) {
    throw new Error(MISSING_PROVIDER_MESSAGE);
  }
  const key = useId();
  const latestRun = useRef(run);

  useLayoutEffect(() => {
    latestRun.current = run;
  });

  useEffect(() => {
    register(key, {
      hasProblems,
      run: (savedRecordId) => latestRun.current(savedRecordId),
    });
  }, [register, key, hasProblems]);

  useEffect(() => () => register(key, null), [register, key]);
}
