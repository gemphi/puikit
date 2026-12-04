import React from 'react';

/**
 * WHAT IS AT WORK, SAID ONCE.
 *
 * A press that starts something must answer at once: the control goes dead and
 * the egg runs in it until the work is done. An app should not have to hold a
 * flag of its own for that, because wherever one is forgotten the press looks
 * ignored. So the kit reads the work off the handler itself.
 *
 * Two halves, and nothing else:
 *
 *   `useWork` wraps a handler. A handler that returns a promise (every `async`
 *   one does) is work: the hook says so while the promise is open and stops
 *   when it settles, however it settles. A handler that returns nothing is
 *   over the moment it is called, and nothing shows.
 *
 *   `BusyContext` carries a form's own submission down to the buttons inside
 *   it, since a submit button never holds the handler that does the work - its
 *   form does.
 */

/** True while the form (or other holder) around this control is at work. */
export const BusyContext = React.createContext(false);

/** Whether the thing around this control is at work. */
export const useBusy = () => React.useContext(BusyContext);

type Handler<E> = ((event: E) => unknown) | undefined;

/**
 * A handler, and whether it is still running. The returned handler is the one
 * to hang on the control; the flag is true from the call until the promise it
 * gave back settles. A handler that returns no promise never raises the flag.
 */
export function useWork<E>(handler: Handler<E>): [Handler<E>, boolean] {
  const [working, setWorking] = React.useState(false);
  const live = React.useRef(true);
  React.useEffect(() => () => { live.current = false; }, []);

  const wrapped = React.useMemo(() => {
    if (!handler) return undefined;
    return (event: E) => {
      const answer = handler(event);
      if (!answer || typeof (answer as Promise<unknown>).then !== 'function') return answer;
      setWorking(true);
      const done = () => { if (live.current) setWorking(false); };
      (answer as Promise<unknown>).then(done, done);
      return answer;
    };
  }, [handler]);

  return [wrapped, working];
}
