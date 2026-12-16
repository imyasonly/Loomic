export type PgmqMessage<T = Record<string, unknown>> = {
  msg_id: number;
  read_ct: number;
  enqueued_at: string;
  vt: string;
  message: T;
};

export type PgmqClient = {
  send(queue: string, payload: Record<string, unknown>, delay?: number): Promise<number>;
  read<T = Record<string, unknown>>(queue: string, vt: number, qty: number): Promise<PgmqMessage<T>[]>;
  readWithPoll<T = Record<string, unknown>>(
    queue: string,
    vt: number,
    qty: number,
    maxPollSeconds?: number,
    pollIntervalMs?: number,
  ): Promise<PgmqMessage<T>[]>;
  deleteMsg(queue: string, msgId: number): Promise<boolean>;
  archive(queue: string, msgId: number): Promise<boolean>;
  setVt(queue: string, msgId: number, vt: number): Promise<void>;
  shutdown(): Promise<void>;
};
