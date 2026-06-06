/**
 * lib/quiz/questions.ts
 *
 * SERVER-ONLY OOP final-quiz bank. The correct answers (`answerId`) must NEVER
 * reach the client — only import this from server code (services / route
 * handlers). The client receives the shuffled, answer-stripped projection built
 * by `projectForClient`, and grading happens server-side via `gradeAnswers`.
 *
 * There are QUIZ_POOL_COUNT (3) independent pools of QUIZ_TOTAL (20) questions.
 * Each attempt rotates to the next pool so a student sees a different set of
 * questions every time (attempt 1 → pool 0, attempt 2 → pool 1, attempt 3 →
 * pool 2). Question ids are globally unique, so projection/grading look up a
 * single global map regardless of pool.
 *
 * Authored from the CS-103 OOP outline (classes/objects, encapsulation,
 * constructors, inheritance, polymorphism, abstraction/interfaces, relationships,
 * exception handling, design patterns, static members, SOLID).
 */

import { QUIZ_TOTAL, QUIZ_POOL_COUNT } from "./config";

export interface QuizOption {
  id: string; // stable per-question option id ("a".."d")
  text: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: QuizOption[];
  answerId: string; // SERVER ONLY
}

/** Client-safe question — no `answerId`. */
export interface ClientQuizQuestion {
  id: string;
  question: string;
  options: QuizOption[];
}

/** Per-attempt permutation: ordered question ids, each with its ordered option ids. */
export type QuizOrder = { id: string; options: string[] }[];

const o = (a: string, b: string, c: string, d: string): QuizOption[] => [
  { id: "a", text: a },
  { id: "b", text: b },
  { id: "c", text: c },
  { id: "d", text: d },
];

// ── Pool A ──────────────────────────────────────────────────────────────────────
const POOL_A: QuizQuestion[] = [
  { id: "a1", question: "A class-level member shared by all objects of a class, belonging to the class itself, is declared as:", options: o("static", "virtual", "abstract", "final"), answerId: "a" },
  { id: "a2", question: "Which of the following is NOT one of the core pillars of OOP?", options: o("Encapsulation", "Inheritance", "Compilation", "Polymorphism"), answerId: "c" },
  { id: "a3", question: "A blueprint or template from which objects are created is called a:", options: o("Method", "Class", "Package", "Variable"), answerId: "b" },
  { id: "a4", question: "A runtime entity that is an instance of a class is called a(n):", options: o("Object", "Interface", "Module", "Pointer"), answerId: "a" },
  { id: "a5", question: "Bundling data with the methods that operate on it, while hiding internal state, is:", options: o("Inheritance", "Abstraction", "Encapsulation", "Polymorphism"), answerId: "c" },
  { id: "a6", question: "Which access modifier makes a member accessible ONLY within its own class?", options: o("public", "protected", "private", "default"), answerId: "c" },
  { id: "a7", question: "A special method automatically invoked when an object is instantiated is the:", options: o("Destructor", "Constructor", "Accessor", "Mutator"), answerId: "b" },
  { id: "a8", question: "Defining several constructors in the same class that differ by parameter list is called:", options: o("Constructor overriding", "Constructor chaining", "Constructor overloading", "Constructor hiding"), answerId: "c" },
  { id: "a9", question: "The mechanism by which a class acquires the attributes and behavior of another class is:", options: o("Inheritance", "Composition", "Aggregation", "Delegation"), answerId: "a" },
  { id: "a10", question: "A subclass providing its own implementation of a method already defined in its base class is:", options: o("Method overloading", "Method overriding", "Method hiding", "Method binding"), answerId: "b" },
  { id: "a11", question: "Multiple methods with the same name but different parameter lists (compile-time polymorphism) is:", options: o("Method overriding", "Method overloading", "Shadowing", "Dynamic dispatch"), answerId: "b" },
  { id: "a12", question: "The ability of a single interface to represent different underlying forms (data types) is:", options: o("Encapsulation", "Abstraction", "Polymorphism", "Modularity"), answerId: "c" },
  { id: "a13", question: "Exposing only the essential features of an object while hiding the implementation details is:", options: o("Abstraction", "Encapsulation", "Inheritance", "Coupling"), answerId: "a" },
  { id: "a14", question: "A class that cannot be instantiated on its own and may declare methods without a body is a(n):", options: o("Final class", "Abstract class", "Static class", "Sealed class"), answerId: "b" },
  { id: "a15", question: "A type that declares method signatures with no implementation, acting as a contract, is a(n):", options: o("Struct", "Interface", "Enum", "Record"), answerId: "b" },
  { id: "a16", question: "A strong 'has-a' relationship in which the part cannot exist independently of the whole is:", options: o("Association", "Aggregation", "Composition", "Inheritance"), answerId: "c" },
  { id: "a17", question: "Which construct is used to handle exceptions raised at runtime?", options: o("if-else", "try-catch", "switch-case", "for-loop"), answerId: "b" },
  { id: "a18", question: "Within exception handling, which block executes whether or not an exception was thrown?", options: o("catch", "throw", "finally", "ensure"), answerId: "c" },
  { id: "a19", question: "Which design pattern guarantees that a class has exactly one instance with a global access point?", options: o("Factory", "Observer", "Singleton", "Adapter"), answerId: "c" },
  { id: "a20", question: "In the SOLID principles, the 'S' stands for:", options: o("Single Responsibility Principle", "Static Resource Principle", "Separation of State Principle", "Simple Reuse Principle"), answerId: "a" },
];

// ── Pool B ──────────────────────────────────────────────────────────────────────
const POOL_B: QuizQuestion[] = [
  { id: "b1", question: "Which describes a method that belongs to the class and can be called without creating an object?", options: o("Instance method", "Static method", "Virtual method", "Abstract method"), answerId: "b" },
  { id: "b2", question: "Which of the following IS one of the four pillars of OOP?", options: o("Recursion", "Inheritance", "Iteration", "Compilation"), answerId: "b" },
  { id: "b3", question: "An object is best described as:", options: o("A reusable function", "An instance of a class", "A primitive data type", "A control loop"), answerId: "b" },
  { id: "b4", question: "A class's data members and member functions are together called its:", options: o("Instances", "Attributes and methods", "Packages", "Pointers"), answerId: "b" },
  { id: "b5", question: "Encapsulation is typically enforced by exposing private fields through:", options: o("Public fields", "Getters and setters", "Global variables", "Friend functions"), answerId: "b" },
  { id: "b6", question: "Which access modifier permits access within the class and its subclasses, but not from unrelated code?", options: o("public", "private", "protected", "none"), answerId: "c" },
  { id: "b7", question: "A constructor that takes no arguments is called a:", options: o("Copy constructor", "Default constructor", "Virtual constructor", "Static constructor"), answerId: "b" },
  { id: "b8", question: "Constructor overloading is an example of:", options: o("Runtime polymorphism", "Compile-time polymorphism", "Inheritance", "Encapsulation"), answerId: "b" },
  { id: "b9", question: "The class whose members are inherited by another class is the:", options: o("Derived class", "Base (parent) class", "Nested class", "Abstract class"), answerId: "b" },
  { id: "b10", question: "In many languages, a base-class method must be marked ___ to be overridden:", options: o("static", "final", "virtual", "private"), answerId: "c" },
  { id: "b11", question: "Two methods area(int) and area(int,int) in one class demonstrate:", options: o("Overriding", "Overloading", "Hiding", "Shadowing"), answerId: "b" },
  { id: "b12", question: "Runtime (dynamic) polymorphism is achieved primarily through:", options: o("Method overloading", "Method overriding", "Constructors", "Static binding"), answerId: "b" },
  { id: "b13", question: "Abstraction is mainly concerned with:", options: o("Hiding implementation complexity", "Copying objects", "Allocating memory", "Looping efficiently"), answerId: "a" },
  { id: "b14", question: "A method declared without a body that subclasses must implement is a(n):", options: o("Static method", "Abstract method", "Final method", "Constructor"), answerId: "b" },
  { id: "b15", question: "Compared with an abstract class, a pure interface usually:", options: o("Holds state and constructors", "Defines only a behavioral contract", "Cannot be inherited", "Is instantiated directly"), answerId: "b" },
  { id: "b16", question: "A 'has-a' relationship in which the part CAN exist independently of the whole is:", options: o("Composition", "Aggregation", "Inheritance", "Abstraction"), answerId: "b" },
  { id: "b17", question: "Code that might raise an exception should be placed in the:", options: o("catch block", "try block", "finally block", "throw block"), answerId: "b" },
  { id: "b18", question: "Cleanup such as closing a file is best placed in the ___ block:", options: o("try", "catch", "finally", "main"), answerId: "c" },
  { id: "b19", question: "A pattern that creates objects without exposing their concrete class is the:", options: o("Singleton", "Factory", "Observer", "Decorator"), answerId: "b" },
  { id: "b20", question: "The 'O' in SOLID stands for the ___ Principle:", options: o("Open/Closed", "Object-Oriented", "Overloading", "Ownership"), answerId: "a" },
];

// ── Pool C ──────────────────────────────────────────────────────────────────────
const POOL_C: QuizQuestion[] = [
  { id: "c1", question: "A variable shared by every instance of a class is a ___ variable:", options: o("local", "instance", "static (class)", "temporary"), answerId: "c" },
  { id: "c2", question: "Which of the following is NOT an OOP concept?", options: o("Encapsulation", "Polymorphism", "Goto statements", "Inheritance"), answerId: "c" },
  { id: "c3", question: "Creating an object from a class is called:", options: o("Declaration", "Instantiation", "Compilation", "Inheritance"), answerId: "b" },
  { id: "c4", question: "A class is a logical grouping of:", options: o("Only data", "Only functions", "Related data and the functions that operate on it", "Unrelated global variables"), answerId: "c" },
  { id: "c5", question: "The primary benefit of encapsulation is:", options: o("Faster loops", "Controlled access and data protection", "Smaller source files", "Automatic inheritance"), answerId: "b" },
  { id: "c6", question: "Which is the MOST restrictive access modifier?", options: o("public", "protected", "private", "default"), answerId: "c" },
  { id: "c7", question: "A method automatically invoked when an object is destroyed is a:", options: o("Constructor", "Destructor", "Mutator", "Accessor"), answerId: "b" },
  { id: "c8", question: "Overloaded methods must differ in:", options: o("Only their return type", "The number or type of parameters", "Only their name", "Nothing at all"), answerId: "b" },
  { id: "c9", question: "A class that inherits from another class is called the:", options: o("Parent class", "Super class", "Derived (child) class", "Base class"), answerId: "c" },
  { id: "c10", question: "For method overriding, the derived method must have:", options: o("A different name", "The same signature as the base method", "Different parameters", "No relation to the base"), answerId: "b" },
  { id: "c11", question: "Operator overloading is a form of:", options: o("Inheritance", "Polymorphism", "Encapsulation", "Abstraction"), answerId: "b" },
  { id: "c12", question: "The phrase 'one interface, many implementations' describes:", options: o("Encapsulation", "Polymorphism", "Recursion", "Composition"), answerId: "b" },
  { id: "c13", question: "Driving a car using only the wheel and pedals while ignoring the engine illustrates:", options: o("Inheritance", "Abstraction", "Overloading", "Aggregation"), answerId: "b" },
  { id: "c14", question: "An abstract class cannot be instantiated because it:", options: o("Is private", "May contain unimplemented (abstract) methods", "Has no name", "Is static"), answerId: "b" },
  { id: "c15", question: "Even without multiple inheritance, a class can implement multiple:", options: o("Parents", "Interfaces", "Constructors", "Objects"), answerId: "b" },
  { id: "c16", question: "A House and its Rooms, where the rooms cease to exist if the house is destroyed, model:", options: o("Composition", "Aggregation", "Inheritance", "Encapsulation"), answerId: "a" },
  { id: "c17", question: "If an exception is thrown and never caught, the program usually:", options: o("Ignores it silently", "Terminates abnormally", "Restarts itself", "Recompiles"), answerId: "b" },
  { id: "c18", question: "A custom exception is normally created by:", options: o("Writing a loop", "Inheriting from an existing exception class", "Using a static method", "Overloading an operator"), answerId: "b" },
  { id: "c19", question: "The pattern where dependents are notified automatically when an object changes state is the:", options: o("Singleton", "Factory", "Observer", "Builder"), answerId: "c" },
  { id: "c20", question: "The 'L' in SOLID refers to the ___ Substitution Principle:", options: o("Liskov", "Layered", "Linear", "Logical"), answerId: "a" },
];

/** All pools, indexed 0..QUIZ_POOL_COUNT-1. Attempt N uses pool (N-1) % count. */
export const QUIZ_POOLS: QuizQuestion[][] = [POOL_A, POOL_B, POOL_C];

// Fail fast if the bank ever drifts from the configured shape.
if (QUIZ_POOLS.length !== QUIZ_POOL_COUNT) {
  throw new Error(`QUIZ_POOLS has ${QUIZ_POOLS.length} pools, expected ${QUIZ_POOL_COUNT}`);
}
for (const [i, pool] of QUIZ_POOLS.entries()) {
  if (pool.length !== QUIZ_TOTAL) {
    throw new Error(`Quiz pool ${i} has ${pool.length} questions, expected ${QUIZ_TOTAL}`);
  }
}

// Global id → question map across all pools (ids are unique).
const BANK_BY_ID = new Map(QUIZ_POOLS.flat().map((q) => [q.id, q]));

/** Maps an attempt number (1-based) to its pool index, rotating through the pools. */
export function poolForAttempt(attemptNumber: number): number {
  return (Math.max(1, attemptNumber) - 1) % QUIZ_POOL_COUNT;
}

/** Fisher–Yates shuffle (returns a new array). */
function shuffle<T>(arr: readonly T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Builds a fresh per-attempt permutation for the given pool (question + option order). */
export function generateQuizOrder(poolIndex: number): QuizOrder {
  const pool = QUIZ_POOLS[poolIndex] ?? QUIZ_POOLS[0];
  return shuffle(pool).map((q) => ({ id: q.id, options: shuffle(q.options.map((opt) => opt.id)) }));
}

/** Projects a stored order into client-safe questions (no answers), honoring the shuffle. */
export function projectForClient(order: QuizOrder): ClientQuizQuestion[] {
  const out: ClientQuizQuestion[] = [];
  for (const entry of order) {
    const q = BANK_BY_ID.get(entry.id);
    if (!q) continue;
    const optById = new Map(q.options.map((opt) => [opt.id, opt]));
    const options = entry.options.map((id) => optById.get(id)).filter((x): x is QuizOption => Boolean(x));
    out.push({ id: q.id, question: q.question, options });
  }
  return out;
}

/**
 * Grades a submitted answer map (qid -> chosen optionId) against ONLY the
 * questions that were served in this attempt's `order` (prevents cross-pool
 * answer stuffing). Unanswered/incorrect count as 0. Total = number served.
 */
export function gradeAnswers(answers: Record<string, unknown>, order: QuizOrder): { score: number; total: number } {
  let score = 0;
  for (const entry of order) {
    const q = BANK_BY_ID.get(entry.id);
    if (q && answers[q.id] === q.answerId) score += 1;
  }
  return { score, total: order.length };
}
