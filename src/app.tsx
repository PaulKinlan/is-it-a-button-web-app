import FileDrop from "./components/FileDrop.tsx";

export default function App() {
  return (
    <div class="wrapper">
      <div class="content" role="main">
        <h1 class="title">Is it a button?</h1>
        <div>
          <h2>What is this?</h2>
          <p>
            This is an early experiment to see if I can build an ML model that
            can classify HTML elements that look like buttons or links?
          </p>
          <p>
            I intend to use it as an accessbility audit in Lighthouse to detect
            if an <code>&lt;a&gt;</code> element visually looks like a{" "}
            <code>&lt;button&gt;</code> and suggest to the author that they might
            want to consider changing the styling.{" "}
            <a href="https://paul.kinlan.me/button-and-link-scraping-for-ml-training/">
              Learn more here
            </a>
          </p>
        </div>
        <FileDrop accept="image/*" multiple />
      </div>
    </div>
  );
}
