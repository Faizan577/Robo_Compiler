/**
 * RobotLang Lexical Analyzer Module
 * Pure compiler logic — zero DOM dependencies.
 * Scans RobotLang source code into real tokens, detailed lexical errors,
 * dynamic symbol table entries, and compiler statistics.
 */
(function (global) {
  'use strict';

  const KEYWORDS = new Set([
    'START',
    'STOP',
    'SET',
    'MOVE',
    'CHECK',
    'FRONT',
    'LEFT',
    'RIGHT',
    'BACK',
    'BLOCKED',
    'CLEAR',
    'DO',
    'TURN',
    'OTHERWISE',
    'ENDCHECK',
    'REPEAT',
    'TIMES',
    'ENDREPEAT',
    'WAIT',
    'SCAN',
    'TRUE',
    'FALSE'
  ]);

  const ASSIGNMENTS = new Set(['IS']);

  const WORD_OPERATORS = new Set(['ADD', 'SUB', 'MUL', 'DIV', 'BOOST', 'MOD', 'AND', 'OR', 'NOT']);

  const SYMBOL_OPERATORS = new Set(['+', '-', '*', '/', '=', '<', '>']);

  const DELIMITERS = new Set(['(', ')', ',', ';', ':']);

  const INVALID_DELIMITERS = new Set(['[', ']', '{', '}']);

  const DIRECTION_KEYWORDS = new Set(['LEFT', 'RIGHT', 'FRONT', 'BACK']);

  const UNKNOWN_MULTI_TOKENS = new Set(['==', '!=', '<=', '>=', '&&', '||', '->', '=>', '::', '**', '++', '--']);

  /**
   * Provided RobotLang Sample Program(s) from the specification prompt.
   */
  const SAMPLE_PROGRAMS = [
    {
      id: 'obstacle-avoidance',
      name: 'Sample 1: Obstacle Avoidance Routine',
      code: [
        'START',
        '',
        'SET DISTANCE IS (5 ADD 3) BOOST 2',
        '',
        'MOVE DISTANCE',
        '',
        'CHECK FRONT BLOCKED DO',
        '',
        'TURN RIGHT',
        '',
        'OTHERWISE',
        '',
        'MOVE 5',
        '',
        'ENDCHECK',
        '',
        'STOP'
      ].join('\n')
    }
  ];

  function isLetter(ch) {
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
  }

  function isAlpha(ch) {
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
  }

  function isDigit(ch) {
    return ch >= '0' && ch <= '9';
  }

  function isWhitespace(ch) {
    return ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n';
  }

  /**
   * Classify a scanned word lexeme into its RobotLang token type.
   * @param {string} word
   * @returns {string}
   */
  function classifyWord(word) {
    const upper = word.toUpperCase();
    if (KEYWORDS.has(upper)) return 'KEYWORD';
    if (ASSIGNMENTS.has(upper)) return 'ASSIGNMENT';
    if (WORD_OPERATORS.has(upper)) return 'OPERATOR';
    return 'IDENTIFIER';
  }

  function createError(line, column, lexeme, errorType, description, suggestedFix) {
    return {
      line,
      column,
      lexeme,
      errorType,
      description,
      suggestedFix: suggestedFix || 'Review RobotLang syntax at this location.',
      message: `${errorType}: ${description} (line ${line}, col ${column})`
    };
  }

  /**
   * Detect structural / contextual lexical issues such as unmatched delimiters
   * or invalid RobotLang keyword usage on the produced token stream.
   * @param {Array} tokens
   * @param {Array} errors
   */
  function validateTokenContext(tokens, errors) {
    const parenStack = [];
    let checkDepth = 0;
    let repeatDepth = 0;

    for (let idx = 0; idx < tokens.length; idx += 1) {
      const tok = tokens[idx];
      if (tok.type === 'LEXICAL_ERROR') continue;

      const upper = tok.lexeme.toUpperCase();
      const prev = idx > 0 ? tokens[idx - 1] : null;
      const next = idx + 1 < tokens.length ? tokens[idx + 1] : null;

      // Track delimiter balance for '(' and ')'
      if (tok.type === 'DELIMITER') {
        if (tok.lexeme === '(') {
          parenStack.push(tok);
        } else if (tok.lexeme === ')') {
          if (parenStack.length === 0) {
            errors.push(
              createError(
                tok.line,
                tok.column,
                ')',
                'Invalid Delimiter',
                'Unmatched closing parenthesis ")" with no opening "(".',
                'Remove the extra ")" or add a matching "(" earlier in the expression.'
              )
            );
          } else {
            parenStack.pop();
          }
        }
      }

      // Invalid RobotLang Keyword Usage checks
      if (tok.type === 'KEYWORD') {
        if (upper === 'SET') {
          if (!next || next.line !== tok.line) {
            errors.push(
              createError(
                tok.line,
                tok.column,
                tok.lexeme,
                'Invalid RobotLang Keyword Usage',
                '"SET" must be followed by an identifier name.',
                'Use format: SET <IDENTIFIER> IS <VALUE>'
              )
            );
          } else if (next.type === 'KEYWORD' || next.type === 'OPERATOR' || next.type === 'ASSIGNMENT') {
            errors.push(
              createError(
                next.line,
                next.column,
                next.lexeme,
                'Invalid RobotLang Keyword Usage',
                `Reserved keyword "${next.lexeme}" cannot be used as an identifier after "SET".`,
                'Choose a valid variable identifier (e.g., DISTANCE, SPEED).'
              )
            );
          }
        } else if (upper === 'TURN') {
          if (!next || next.line !== tok.line || !DIRECTION_KEYWORDS.has(next.lexeme.toUpperCase())) {
            errors.push(
              createError(
                tok.line,
                tok.column,
                next && next.line === tok.line ? `${tok.lexeme} ${next.lexeme}` : tok.lexeme,
                'Invalid RobotLang Keyword Usage',
                '"TURN" must be followed by a valid direction keyword (LEFT, RIGHT, FRONT, BACK).',
                'Replace with "TURN LEFT" or "TURN RIGHT".'
              )
            );
          }
        } else if (upper === 'CHECK') {
          checkDepth += 1;
        } else if (upper === 'OTHERWISE') {
          if (checkDepth <= 0) {
            errors.push(
              createError(
                tok.line,
                tok.column,
                tok.lexeme,
                'Invalid RobotLang Keyword Usage',
                '"OTHERWISE" used outside of an active CHECK ... ENDCHECK block.',
                'Place "OTHERWISE" inside a matching CHECK ... ENDCHECK block.'
              )
            );
          }
        } else if (upper === 'ENDCHECK') {
          if (checkDepth <= 0) {
            errors.push(
              createError(
                tok.line,
                tok.column,
                tok.lexeme,
                'Invalid RobotLang Keyword Usage',
                '"ENDCHECK" has no matching "CHECK" statement.',
                'Add a preceding "CHECK <CONDITION> DO" or remove "ENDCHECK".'
              )
            );
          } else {
            checkDepth -= 1;
          }
        } else if (upper === 'REPEAT') {
          repeatDepth += 1;
        } else if (upper === 'ENDREPEAT') {
          if (repeatDepth <= 0) {
            errors.push(
              createError(
                tok.line,
                tok.column,
                tok.lexeme,
                'Invalid RobotLang Keyword Usage',
                '"ENDREPEAT" has no matching "REPEAT" statement.',
                'Add a preceding "REPEAT" block or remove "ENDREPEAT".'
              )
            );
          } else {
            repeatDepth -= 1;
          }
        }
      }

      if (tok.type === 'ASSIGNMENT' && upper === 'IS') {
        if (!prev || prev.line !== tok.line || (prev.type !== 'IDENTIFIER' && prev.type !== 'LEXICAL_ERROR')) {
          errors.push(
            createError(
              tok.line,
              tok.column,
              tok.lexeme,
              'Invalid RobotLang Keyword Usage',
              '"IS" assignment must follow a variable identifier.',
              'Use format: SET <IDENTIFIER> IS <EXPRESSION>'
            )
          );
        }
      }
    }

    // Any unclosed '(' remaining
    parenStack.forEach((openParen) => {
      errors.push(
        createError(
          openParen.line,
          openParen.column,
          '(',
          'Invalid Delimiter',
          'Unclosed opening parenthesis "(" has no matching ")".',
          'Add a closing ")" at the end of the grouped expression.'
        )
      );
    });
  }

  /**
   * Tokenize RobotLang source code.
   * @param {string} source
   */
  function tokenize(source) {
    const startPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const input = typeof source === 'string' ? source : '';
    const tokens = [];
    const errors = [];

    let i = 0;
    let line = 1;
    let column = 1;

    while (i < input.length) {
      const ch = input[i];

      // Whitespace
      if (isWhitespace(ch)) {
        if (ch === '\n') {
          line += 1;
          column = 1;
        } else {
          column += 1;
        }
        i += 1;
        continue;
      }

      // Single-line comments (# or //)
      if (ch === '#' || (ch === '/' && input[i + 1] === '/')) {
        while (i < input.length && input[i] !== '\n') {
          i += 1;
          column += 1;
        }
        continue;
      }

      // Multi-line block comments /* ... */ (detect Unterminated Comment)
      if (ch === '/' && input[i + 1] === '*') {
        const startLine = line;
        const startCol = column;
        i += 2;
        column += 2;
        let closed = false;

        while (i < input.length) {
          if (input[i] === '*' && input[i + 1] === '/') {
            closed = true;
            i += 2;
            column += 2;
            break;
          }
          if (input[i] === '\n') {
            line += 1;
            column = 1;
          } else {
            column += 1;
          }
          i += 1;
        }

        if (!closed) {
          errors.push(
            createError(
              startLine,
              startCol,
              '/*',
              'Unterminated Comment',
              'Block comment opened with "/*" was never closed with "*/".',
              'Add closing "*/" at the end of the comment block.'
            )
          );
        }
        continue;
      }

      // Identifiers, Keywords, Assignments, and Word Operators
      if (isLetter(ch)) {
        const startCol = column;
        let lexeme = '';
        let hasAlpha = false;
        while (i < input.length && (isLetter(input[i]) || isDigit(input[i]))) {
          if (isAlpha(input[i])) hasAlpha = true;
          lexeme += input[i];
          i += 1;
          column += 1;
        }

        // Underscore-only identifier (e.g., "_" or "__") is invalid
        if (!hasAlpha) {
          const err = createError(
            line,
            startCol,
            lexeme,
            'Invalid Identifier',
            `Identifier "${lexeme}" contains no alphabetic characters.`,
            'Begin identifiers with a letter (e.g., DISTANCE, ROBOT_X).'
          );
          errors.push(err);
          tokens.push({
            index: tokens.length + 1,
            lexeme,
            type: 'LEXICAL_ERROR',
            line,
            column: startCol
          });
          continue;
        }

        tokens.push({
          index: tokens.length + 1,
          lexeme,
          type: classifyWord(lexeme),
          line,
          column: startCol
        });
        continue;
      }

      // Numeric Literals (integers and floats) + Invalid Number / Invalid Identifier
      if (isDigit(ch)) {
        const startCol = column;
        let lexeme = '';
        let dotCount = 0;
        let invalidNum = false;

        while (i < input.length && (isDigit(input[i]) || input[i] === '.')) {
          if (input[i] === '.') {
            dotCount += 1;
            if (dotCount > 1 || !isDigit(input[i + 1] || '')) {
              invalidNum = true;
            }
          }
          lexeme += input[i];
          i += 1;
          column += 1;
        }

        // Letters immediately trailing digits (e.g., 5ABC)
        if (i < input.length && isLetter(input[i])) {
          while (i < input.length && (isLetter(input[i]) || isDigit(input[i]))) {
            lexeme += input[i];
            i += 1;
            column += 1;
          }
          const err = createError(
            line,
            startCol,
            lexeme,
            'Invalid Identifier',
            `Token "${lexeme}" starts with a digit and cannot be a valid identifier or number.`,
            'Start identifiers with a letter (e.g., VAR_5) or separate the number with whitespace.'
          );
          errors.push(err);
          tokens.push({
            index: tokens.length + 1,
            lexeme,
            type: 'LEXICAL_ERROR',
            line,
            column: startCol
          });
          continue;
        }

        if (invalidNum) {
          const err = createError(
            line,
            startCol,
            lexeme,
            'Invalid Number',
            `Malformed numeric literal "${lexeme}".`,
            'Use a valid integer or single-decimal number (e.g., 5 or 5.25).'
          );
          errors.push(err);
          tokens.push({
            index: tokens.length + 1,
            lexeme,
            type: 'LEXICAL_ERROR',
            line,
            column: startCol
          });
          continue;
        }

        tokens.push({
          index: tokens.length + 1,
          lexeme,
          type: 'NUMBER',
          line,
          column: startCol
        });
        continue;
      }

      // String Literals
      if (ch === '"') {
        const startCol = column;
        let lexeme = '"';
        i += 1;
        column += 1;
        let closed = false;

        while (i < input.length && input[i] !== '\n') {
          lexeme += input[i];
          if (input[i] === '"') {
            closed = true;
            i += 1;
            column += 1;
            break;
          }
          i += 1;
          column += 1;
        }

        if (!closed) {
          errors.push(
            createError(
              line,
              startCol,
              lexeme,
              'Unknown Token',
              `Unterminated string literal ${lexeme}.`,
              'Close the string literal with a matching double quote (").'
            )
          );
          tokens.push({
            index: tokens.length + 1,
            lexeme,
            type: 'LEXICAL_ERROR',
            line,
            column: startCol
          });
        } else {
          tokens.push({
            index: tokens.length + 1,
            lexeme,
            type: 'STRING',
            line,
            column: startCol
          });
        }
        continue;
      }

      // Unknown multi-character symbol sequences (e.g., ==, !=, <=, >=, &&, ||, ??, ->)
      const twoChar = input.slice(i, i + 2);
      if (UNKNOWN_MULTI_TOKENS.has(twoChar)) {
        errors.push(
          createError(
            line,
            column,
            twoChar,
            'Unknown Token',
            `Unsupported multi-character token "${twoChar}" in RobotLang.`,
            'Use valid RobotLang operators (ADD, SUB, MUL, DIV, BOOST, IS, +, -, *, /).'
          )
        );
        tokens.push({
          index: tokens.length + 1,
          lexeme: twoChar,
          type: 'LEXICAL_ERROR',
          line,
          column
        });
        i += 2;
        column += 2;
        continue;
      }

      // Invalid Delimiters (brackets/braces not part of RobotLang)
      if (INVALID_DELIMITERS.has(ch)) {
        errors.push(
          createError(
            line,
            column,
            ch,
            'Invalid Delimiter',
            `Delimiter "${ch}" is not supported in RobotLang.`,
            'Use parentheses "(" and ")" for grouping expressions.'
          )
        );
        tokens.push({
          index: tokens.length + 1,
          lexeme: ch,
          type: 'LEXICAL_ERROR',
          line,
          column
        });
        i += 1;
        column += 1;
        continue;
      }

      // Valid Delimiters
      if (DELIMITERS.has(ch)) {
        tokens.push({
          index: tokens.length + 1,
          lexeme: ch,
          type: 'DELIMITER',
          line,
          column
        });
        i += 1;
        column += 1;
        continue;
      }

      // Symbol Operators
      if (SYMBOL_OPERATORS.has(ch)) {
        tokens.push({
          index: tokens.length + 1,
          lexeme: ch,
          type: ch === '=' ? 'ASSIGNMENT' : 'OPERATOR',
          line,
          column
        });
        i += 1;
        column += 1;
        continue;
      }

      // Standalone '.' not part of a number
      if (ch === '.') {
        errors.push(
          createError(
            line,
            column,
            ch,
            'Invalid Number',
            `Stray decimal point "." without digits.`,
            'Provide digits around "." (e.g., 0.5) or remove it.'
          )
        );
        tokens.push({
          index: tokens.length + 1,
          lexeme: ch,
          type: 'LEXICAL_ERROR',
          line,
          column
        });
        i += 1;
        column += 1;
        continue;
      }

      // Repeated unrecognized characters -> Unknown Token; single -> Invalid Character
      const startCol = column;
      let bad = ch;
      if (input[i + 1] === ch && !isWhitespace(ch) && !isLetter(ch) && !isDigit(ch)) {
        while (i + 1 < input.length && input[i + 1] === ch) {
          i += 1;
          column += 1;
          bad += ch;
        }
        errors.push(
          createError(
            line,
            startCol,
            bad,
            'Unknown Token',
            `Unrecognized token sequence "${bad}".`,
            'Remove the invalid sequence or replace it with valid RobotLang syntax.'
          )
        );
      } else {
        errors.push(
          createError(
            line,
            startCol,
            bad,
            'Invalid Character',
            `Character "${bad}" is not valid in the RobotLang alphabet.`,
            'Remove the invalid character or use supported RobotLang symbols.'
          )
        );
      }

      tokens.push({
        index: tokens.length + 1,
        lexeme: bad,
        type: 'LEXICAL_ERROR',
        line,
        column: startCol
      });
      i += 1;
      column += 1;
    }

    // Contextual delimiter/keyword validation on the token stream
    validateTokenContext(tokens, errors);

    const endPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const executionTimeMs = Math.max(0.01, Number((endPerf - startPerf).toFixed(3)));
    const symbolTable = buildSymbolTable(tokens);
    const statistics = computeStatistics(input, tokens, errors, executionTimeMs);

    return {
      tokens,
      errors,
      symbolTable,
      statistics,
      totalTokens: tokens.length,
      errorCount: errors.length
    };
  }

  /**
   * Infer RobotLang data type and formatted current value from expression tokens.
   * @param {Array} exprTokens
   */
  function evaluateAssignmentExpression(exprTokens) {
    if (!exprTokens || exprTokens.length === 0) {
      return { dataType: 'Unassigned', currentValue: '—' };
    }

    if (exprTokens.length === 1) {
      const only = exprTokens[0];
      if (only.type === 'NUMBER') {
        return {
          dataType: only.lexeme.includes('.') ? 'Float' : 'Number',
          currentValue: only.lexeme
        };
      }
      if (only.type === 'STRING') {
        return { dataType: 'String', currentValue: only.lexeme };
      }
      if (only.lexeme.toUpperCase() === 'TRUE' || only.lexeme.toUpperCase() === 'FALSE') {
        return { dataType: 'Boolean', currentValue: only.lexeme.toUpperCase() };
      }
      if (only.type === 'IDENTIFIER') {
        return { dataType: 'Reference', currentValue: only.lexeme };
      }
    }

    const exprText = exprTokens.map((t) => t.lexeme).join(' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');
    const hasString = exprTokens.some((t) => t.type === 'STRING');
    const hasNumeric = exprTokens.some((t) => t.type === 'NUMBER' || t.type === 'OPERATOR');

    if (hasString) {
      return { dataType: 'String', currentValue: exprText };
    }
    if (hasNumeric) {
      return { dataType: 'Numeric Expr', currentValue: exprText };
    }
    return { dataType: 'Expression', currentValue: exprText };
  }

  /**
   * Dynamically construct the Symbol Table from scanned RobotLang tokens.
   * - Inserts identifiers only.
   * - Never inserts duplicates; updates existing entries.
   * - Assigns deterministic virtual memory addresses.
   * @param {Array} tokens
   */
  function buildSymbolTable(tokens) {
    const tableMap = new Map();
    let nextAddress = 0x1000;
    let checkDepth = 0;
    let repeatDepth = 0;

    // Group tokens by source line for clean assignment extraction
    const linesMap = new Map();
    tokens.forEach((tok) => {
      if (!linesMap.has(tok.line)) linesMap.set(tok.line, []);
      linesMap.get(tok.line).push(tok);
    });

    linesMap.forEach((lineTokens) => {
      for (let idx = 0; idx < lineTokens.length; idx += 1) {
        const tok = lineTokens[idx];
        const upper = tok.lexeme.toUpperCase();

        if (tok.type === 'KEYWORD') {
          if (upper === 'CHECK') checkDepth += 1;
          else if (upper === 'ENDCHECK' && checkDepth > 0) checkDepth -= 1;
          else if (upper === 'REPEAT') repeatDepth += 1;
          else if (upper === 'ENDREPEAT' && repeatDepth > 0) repeatDepth -= 1;
          continue;
        }

        if (tok.type !== 'IDENTIFIER') continue;

        const scope =
          checkDepth > 0 ? 'CHECK Block' : repeatDepth > 0 ? 'REPEAT Block' : 'Global';

        // Check if this identifier is the target of a SET <ID> IS <EXPR> or <ID> = <EXPR>
        const prev = idx > 0 ? lineTokens[idx - 1] : null;
        const next = idx + 1 < lineTokens.length ? lineTokens[idx + 1] : null;
        const isAssignmentTarget =
          (next && next.type === 'ASSIGNMENT') ||
          (prev && prev.type === 'KEYWORD' && prev.lexeme.toUpperCase() === 'SET');

        let dataType = 'Variable';
        let currentValue = 'Referenced';
        let category = 'Identifier';

        if (isAssignmentTarget && next && next.type === 'ASSIGNMENT') {
          const exprTokens = lineTokens.slice(idx + 2);
          const evaluated = evaluateAssignmentExpression(exprTokens);
          dataType = evaluated.dataType;
          currentValue = evaluated.currentValue;
          category = 'Variable (Initialized)';
        }

        const existing = tableMap.get(tok.lexeme);
        if (!existing) {
          const addressHex = `0x${nextAddress.toString(16).toUpperCase()}`;
          nextAddress += 4;
          tableMap.set(tok.lexeme, {
            identifier: tok.lexeme,
            category,
            dataType: isAssignmentTarget ? dataType : 'Declared / Reference',
            currentValue: isAssignmentTarget ? currentValue : 'Uninitialized',
            scope,
            memoryAddress: addressHex
          });
        } else if (isAssignmentTarget && next && next.type === 'ASSIGNMENT') {
          // Update existing entry without duplicating
          existing.category = category;
          existing.dataType = dataType;
          existing.currentValue = currentValue;
          existing.scope = scope;
        }
      }
    });

    return Array.from(tableMap.values());
  }

  /**
   * Calculate dynamic compiler statistics from the lexical analysis run.
   */
  function computeStatistics(source, tokens, errors, executionTimeMs) {
    const totalLines = source.length === 0 ? 0 : source.split('\n').length;
    let keywords = 0;
    let identifiers = 0;
    let numbers = 0;
    let operators = 0;
    let delimiters = 0;

    tokens.forEach((tok) => {
      if (tok.type === 'KEYWORD') keywords += 1;
      else if (tok.type === 'IDENTIFIER') identifiers += 1;
      else if (tok.type === 'NUMBER') numbers += 1;
      else if (tok.type === 'OPERATOR' || tok.type === 'ASSIGNMENT') operators += 1;
      else if (tok.type === 'DELIMITER') delimiters += 1;
    });

    return {
      totalLines,
      totalTokens: tokens.length,
      keywords,
      identifiers,
      numbers,
      operators,
      delimiters,
      errors: errors.length,
      executionTimeMs
    };
  }

  /**
   * Build line-by-line lexical breakdown for Line DFA generation.
   */
  function groupByLine(source, result) {
    const lines = (typeof source === 'string' ? source : '').split('\n');
    const tokensByLine = new Map();
    const errorsByLine = new Map();

    result.tokens.forEach((tok) => {
      if (!tokensByLine.has(tok.line)) tokensByLine.set(tok.line, []);
      tokensByLine.get(tok.line).push(tok);
    });

    result.errors.forEach((err) => {
      if (!errorsByLine.has(err.line)) errorsByLine.set(err.line, []);
      errorsByLine.get(err.line).push(err);
    });

    return lines.map((text, index) => {
      const lineNumber = index + 1;
      return {
        lineNumber,
        text,
        tokens: tokensByLine.get(lineNumber) || [],
        errors: errorsByLine.get(lineNumber) || []
      };
    });
  }

  global.RobotLangLexer = {
    KEYWORDS,
    ASSIGNMENTS,
    WORD_OPERATORS,
    SAMPLE_PROGRAMS,
    classifyWord,
    tokenize,
    buildSymbolTable,
    computeStatistics,
    groupByLine
  };
})(window);
