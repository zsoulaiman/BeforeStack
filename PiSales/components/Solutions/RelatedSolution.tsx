import React from "react";
import Image from "next/image";
import Link from "next/link";
import SolutionData from "./solutionData";

const RelatedSolution = async () => {
  return (
    <>
      <div className="animate_top rounded-md border border-stroke bg-white p-9 shadow-solid-13 dark:border-strokedark dark:bg-blacksection">
        <h4 className="mb-7.5 text-2xl font-semibold text-black dark:text-white">
          Related Solutions
        </h4>

        <div>
          {SolutionData.slice(0, 3).map((solution, key) => (
            <div
              className="mb-7.5 flex flex-wrap gap-4 xl:flex-nowrap 2xl:gap-6"
              key={key}
            >
              <div className="max-w-45 relative h-18 w-45">
                {solution.mainImage ? (
                  <Image fill src={solution.mainImage} alt="Solution" />
                ) : (
                  "No image"
                )}
              </div>
              <div>
                <div className="mb-2">
                  <span className="inline-block rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                    {solution.category}
                  </span>
                </div>
                <h5 className="text-md font-medium text-black transition-all duration-300 hover:text-primary dark:text-white dark:hover:text-primary">
                  <Link href={`/solutions/solution-details`}>
                    {" "}
                    {solution.title.slice(0, 40)}...
                  </Link>
                </h5>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};

export default RelatedSolution;
