type Listener = () => void;

interface RequestActivitySnapshot {
  pendingRequests: number;
  cycle: number | null;
}

const EMPTY_SNAPSHOT: RequestActivitySnapshot = {
  pendingRequests: 0,
  cycle: null,
};

let snapshot = EMPTY_SNAPSHOT;
let nextCycle = 1;
const listeners = new Set<Listener>();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

export function subscribeToRequestActivity(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getRequestActivitySnapshot(): RequestActivitySnapshot {
  return snapshot;
}

export function beginRequestActivity(): () => void {
  snapshot = {
    pendingRequests: snapshot.pendingRequests + 1,
    cycle: snapshot.cycle ?? nextCycle++,
  };
  notifyListeners();

  let finished = false;
  return () => {
    if (finished) return;
    finished = true;
    const pendingRequests = Math.max(0, snapshot.pendingRequests - 1);
    snapshot = {
      pendingRequests,
      cycle: pendingRequests > 0 ? snapshot.cycle : null,
    };
    notifyListeners();
  };
}

export function getEmptyRequestActivitySnapshot(): RequestActivitySnapshot {
  return EMPTY_SNAPSHOT;
}
