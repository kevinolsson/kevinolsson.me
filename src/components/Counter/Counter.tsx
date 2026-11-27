import React, { useState } from "react";

const row = "flex items-center justify-center not-last:mb-4";
const button =
  "cursor-pointer appearance-none rounded-[2px] border-2 border-solid border-transparent bg-[rgba(112,76,182,0.1)] px-3 pb-1 text-[32px] text-[rgb(112,76,182)] outline-none transition-all duration-150 ease-[ease] hover:border-[rgba(112,76,182,0.4)] focus:border-[rgba(112,76,182,0.4)] active:bg-[rgba(112,76,182,0.2)]";

export const Counter = (): React.JSX.Element => {
  const [count, setCount] = useState(0);
  const [incrementAmount, setIncrementAmount] = useState("2");

  return (
    <div>
      <div className={row}>
        <button
          className={button}
          aria-label="Decrement value"
          onClick={() => setCount(count - 1)}
        >
          -
        </button>
        <span className="mt-[2px] px-4 font-['Courier_New',Courier,monospace] text-[78px]">
          {count}
        </span>
        <button
          className={button}
          aria-label="Increment value"
          onClick={() => setCount(count + 1)}
        >
          +
        </button>
      </div>
      <div className={row}>
        <input
          className="mr-2 w-16 p-[2px] text-center text-[32px]"
          aria-label="Set increment amount"
          value={incrementAmount}
          onChange={e => setIncrementAmount(e.target.value)}
        />
        <button
          className={button}
          onClick={() => setCount(count + (Number(incrementAmount) || 0))}
        >
          Add Amount
        </button>
      </div>
    </div>
  );
};
