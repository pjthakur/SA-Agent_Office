"use client";
import { create } from "zustand";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Question {
  title: string;
  description: string;
  action: string;
  destructive?: boolean;
}

const useQuestion = create<{
  open: boolean;
  question: Question | null;
  answer: (value: boolean) => void;
}>(() => ({ open: false, question: null, answer: () => {} }));

// The dialog has no trigger of its own, so it remembers who asked.
let asker: Element | null = null;

/** Ask before something hard to undo. Resolves to the person's answer. */
export function confirmAction(question: Question): Promise<boolean> {
  asker = document.activeElement;
  return new Promise((resolve) =>
    useQuestion.setState({
      open: true,
      question,
      answer: (value) => {
        useQuestion.setState({ open: false, answer: () => {} });
        resolve(value);
      },
    }),
  );
}

export function ConfirmHost() {
  const { open, question, answer } = useQuestion();
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && answer(false)}>
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (asker instanceof HTMLElement && asker.isConnected) asker.focus();
          else document.getElementById("workspace-content")?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{question?.title}</AlertDialogTitle>
          <AlertDialogDescription>
            {question?.description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={question?.destructive ? "destructive" : "default"}
            onClick={() => answer(true)}
          >
            {question?.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
